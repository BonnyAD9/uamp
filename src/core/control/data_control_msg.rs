use std::{env, fmt::Display, mem, path::PathBuf, str::FromStr};

use itertools::Itertools;
use log::warn;
use pareg::{
    ArgErrKind, ArgError, FromArgStr, has_any_key, mval_arg, split_arg,
    starts_any, val_arg,
};
use serde::{Deserialize, Serialize};

use crate::core::{
    Alias, AppCtrl, Msg, Origin, Result, UampApp,
    control::types::{AddTag, RemoveTag},
    query::{ComposedFilter, Query},
    server::{
        SubMsg,
        sub::{
            self, InsertIntoPlaylist, PlaylistJump, RemoveFromPlaylist,
            ReorderPlaylistStack,
        },
    },
};

//===========================================================================//
//                                   Public                                  //
//===========================================================================//

/// Messages that can be safely send across threads, but not necesarily esily
/// copied.
#[derive(Clone, Debug, Serialize, Deserialize)]
pub enum DataControlMsg {
    /// Invoke alias.
    Alias(Alias),
    /// Sets the current playlist end action.
    SetPlaylistEndAction(Option<Alias>),
    /// Sets the current playlist
    SetPlaylist(Query),
    /// Pushes new playlist.
    PushPlaylist(Query),
    /// Pushes new playlist and seamlessly moves the currently playing song
    /// from the current playlist to the start of the new playlist.
    PushPlaylistAndCur(Query),
    /// Add songs specified by the filter to the end of the playlist.
    Queue(Query),
    /// Add songs specified by the filter after the current song in playlist.
    PlayNext(Query),
    /// Restart uamp with the given binary when that binary becomes available.
    Restart(Option<PathBuf>),
    /// Reorder the playlist stack.
    ReorderPlaylistStack(Vec<usize>),
    /// Play songs at the given paths as temporary.
    PlayTmp(Vec<PathBuf>),
    /// Remove songs given by query from the library.
    RemoveFromLibrary(Query),
    /// Retain songs in playlist that match the given filter.
    PlaylistRetain(ComposedFilter),
    /// Add the given tag to the songs specified by the query.
    AddTag(AddTag),
    /// Remove the given tag from all songs specified by the query.
    RemoveTag(RemoveTag),
}

impl DataControlMsg {
    pub fn min_origin(&self) -> Origin {
        match self {
            Self::PlayTmp(_) => Origin::Local,
            Self::Restart(Some(_)) => Origin::Internal,
            Self::Restart(None) => Origin::Local,
            Self::Alias(_) => Origin::Local,
            Self::SetPlaylistEndAction(_) => Origin::Local,
            _ => Origin::Remote,
        }
    }
}

impl UampApp {
    /// Handles events for [`DataControlMsg`]
    pub(in crate::core) fn data_control_event(
        &mut self,
        _ctrl: &mut AppCtrl,
        msg: DataControlMsg,
    ) -> Result<Vec<Msg>> {
        match msg {
            DataControlMsg::Alias(name) => return self.invoke_alias(&name),
            DataControlMsg::SetPlaylistEndAction(act) => {
                self.player.mut_playlist().on_end = act.clone();
                self.client_update(SubMsg::SetPlaylistEndAction(act.into()));
            }
            DataControlMsg::SetPlaylist(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                self.player.play_playlist(
                    &mut self.library,
                    songs.into(),
                    false,
                );
                self.client_update_set_playlist(|p| {
                    SubMsg::SetPlaylist(p.into())
                });
            }
            DataControlMsg::PushPlaylist(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                let play = self.player.is_playing();
                self.player.push_playlist(
                    &mut self.library,
                    songs.into(),
                    play,
                );
                self.client_update_set_playlist(|p| {
                    SubMsg::PushPlaylist(p.into())
                });
            }
            DataControlMsg::PushPlaylistAndCur(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                self.player.push_with_cur(songs.into());
                self.client_update_set_playlist(|p| {
                    SubMsg::PushPlaylistWithCur(p.into())
                });
            }
            DataControlMsg::Queue(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                let pl = self.player.mut_playlist();
                let len = pl.len();
                pl.extend(songs.iter().copied());
                self.client_update(SubMsg::InsertIntoPlaylist(
                    InsertIntoPlaylist::new(songs, len, 0),
                ));
            }
            DataControlMsg::PlayNext(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                let pl = self.player.mut_playlist();
                let cur = pl.current_idx().map(|c| c + 1).unwrap_or(pl.len());
                pl.play_next(songs.iter().copied());
                self.client_update(SubMsg::InsertIntoPlaylist(
                    InsertIntoPlaylist::new(songs, cur, 0),
                ));
            }
            DataControlMsg::Restart(exe) => {
                self.restart_path = None;
                let exe = if let Some(exe) = exe {
                    exe
                } else {
                    env::current_exe()?
                };
                self.restart_path = Some(exe);
                self.client_update(SubMsg::Restarting);
            }
            DataControlMsg::ReorderPlaylistStack(ord) => {
                self.player.reorder_playlist(&mut self.library, &ord)?;
                self.client_update(SubMsg::ReorderPlaylistStack(
                    ReorderPlaylistStack::new(
                        ord.into(),
                        PlaylistJump::new(&self.player),
                    ),
                ));
            }
            DataControlMsg::PlayTmp(paths) => {
                let ids = self.library.add_tmp_paths(&paths)?;

                self.player
                    .push_playlist(&mut self.library, ids.into(), true);
                self.hard_pause_at = None;
                self.client_update_tmp_songs();
            }
            DataControlMsg::RemoveFromLibrary(q) => {
                let songs = q.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                self.remove_songs(songs);
            }
            DataControlMsg::PlaylistRetain(f) => {
                let mut buf = String::new();
                let mut rem_ranges: Vec<[usize; 2]> = vec![];
                let cur_changed = self.player.retain_current(
                    &mut self.library,
                    |l, s, i| {
                        let res = f.matches(&l[s], &mut buf);
                        if !res {
                            if let Some(r) = rem_ranges.last_mut() {
                                if r[1] == i {
                                    r[1] += 1;
                                }
                            } else {
                                rem_ranges.push([i, i + 1]);
                            }
                        }
                        res
                    },
                );

                // Estimation of message size for heurestic of better message
                // to send to clients.
                let mut to_send_ranges = rem_ranges.len() * 2;
                if cur_changed {
                    to_send_ranges += 10;
                }

                if to_send_ranges > self.player.playlist().len() {
                    self.client_update_set_playlist(|p| {
                        SubMsg::SetPlaylist(p.into())
                    });
                } else {
                    self.client_update(SubMsg::RemoveFromPlaylist(
                        RemoveFromPlaylist::new(rem_ranges, 0),
                    ));
                    if cur_changed {
                        self.client_update(SubMsg::PlaylistJump(
                            PlaylistJump::new(&self.player),
                        ));
                    }
                }
            }
            DataControlMsg::AddTag(m) => {
                let songs = m.query.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                if songs.is_empty() {
                    return Ok(vec![]);
                }
                self.library.add_tag(m.hidden, m.name.clone(), &songs);
                self.client_update(SubMsg::AddTag(
                    sub::AddTag::new(m.hidden, m.name, songs).into(),
                ));
            }
            DataControlMsg::RemoveTag(m) => {
                let songs = m.query.get_ids(
                    &self.library,
                    self.config.simple_sorting(),
                    self.config.default_base().clone(),
                    &self.player,
                )?;
                if songs.is_empty() {
                    return Ok(vec![]);
                }
                self.library.remove_tag(&m.name, &songs);
                self.client_update(SubMsg::RemoveTag(
                    sub::RemoveTag::new(m.name, songs).into(),
                ));
            }
        }

        Ok(vec![])
    }
}

impl FromStr for DataControlMsg {
    type Err = ArgError;

    fn from_str(s: &str) -> std::result::Result<Self, Self::Err> {
        match s {
            v if has_any_key!(v, '=', "al", "alias") => {
                Ok(DataControlMsg::Alias(val_arg(v, '=')?))
            }
            v if has_any_key!(
                v,
                '=',
                "spea",
                "pl-end",
                "playlist-end",
                "playlist-end-action"
            ) =>
            {
                Ok(DataControlMsg::SetPlaylistEndAction(mval_arg(v, '=')?))
            }
            v if has_any_key!(v, '=', "set-playlist", "sp") => {
                Ok(DataControlMsg::SetPlaylist(
                    mval_arg(v, '=')?.unwrap_or_default(),
                ))
            }
            v if has_any_key!(v, '=', "push-playlist", "push") => {
                Ok(DataControlMsg::PushPlaylist(
                    mval_arg(v, '=')?.unwrap_or_default(),
                ))
            }
            v if has_any_key!(v, '=', "push-with-cur", "push-cur", "pc") => {
                Ok(DataControlMsg::PushPlaylistAndCur(
                    mval_arg(v, '=')?.unwrap_or_default(),
                ))
            }
            v if has_any_key!(v, '=', "queue", "q") => Ok(
                DataControlMsg::Queue(mval_arg(v, '=')?.unwrap_or_default()),
            ),
            v if has_any_key!(v, '=', "play-next", "queue-next", "qn") => {
                Ok(DataControlMsg::PlayNext(
                    mval_arg(v, '=')?.unwrap_or_default(),
                ))
            }
            "restart" => Ok(DataControlMsg::Restart(None)),
            v if starts_any!(v, "rps=", "reorder-playlist-stack=") => {
                let (_, v) = v.split_once("=").unwrap();
                Ok(DataControlMsg::ReorderPlaylistStack(split_arg(v, ",")?))
            }
            v if starts_any!(v, "p=", "play=") => {
                let (_, v) = v.split_once("=").unwrap();
                Ok(DataControlMsg::PlayTmp(parse_path_list(v)?))
            }
            v if starts_any!(v, "remove-from-library=") => {
                Ok(DataControlMsg::RemoveFromLibrary(val_arg(v, '=')?))
            }
            v if starts_any!(v, "playlist-retain=") => {
                Ok(DataControlMsg::PlaylistRetain(val_arg(v, '=')?))
            }
            v if starts_any!(v, "add-tag=", "tag=") => {
                Ok(DataControlMsg::AddTag(val_arg(v, '=')?))
            }
            v if starts_any!(v, "remove-tag=", "untag=") => {
                Ok(DataControlMsg::RemoveTag(val_arg(v, '=')?))
            }
            v => ArgError::from_msg(
                ArgErrKind::UnknownArgument,
                "Unknown control msg.",
                v.to_string(),
            )
            .err(),
        }
    }
}

impl Display for DataControlMsg {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            DataControlMsg::Alias(alias) => write!(f, "al={alias}"),
            DataControlMsg::SetPlaylistEndAction(None) => write!(f, "spea"),
            DataControlMsg::SetPlaylistEndAction(Some(act)) => {
                write!(f, "spea={act}")
            }
            DataControlMsg::SetPlaylist(ft) => write!(f, "sp={ft}"),
            DataControlMsg::PushPlaylist(ft) => write!(f, "push={ft}"),
            DataControlMsg::PushPlaylistAndCur(ft) => write!(f, "pc={ft}"),
            DataControlMsg::Queue(ft) => write!(f, "q={ft}"),
            DataControlMsg::PlayNext(ft) => write!(f, "qn={ft}"),
            DataControlMsg::Restart(None) => write!(f, "restart"),
            DataControlMsg::Restart(_) => {
                warn!("Attempted to form restart with path.");
                write!(f, "restart")
            }
            DataControlMsg::ReorderPlaylistStack(ord) => {
                write!(
                    f,
                    "rps={}",
                    ord.iter().map(|a| a.to_string()).join(",")
                )
            }
            DataControlMsg::PlayTmp(p) => {
                write!(
                    f,
                    "p={}",
                    p.iter()
                        .map(|a| a.display().to_string().replace(',', ",,"))
                        .join(",")
                )
            }
            DataControlMsg::RemoveFromLibrary(q) => {
                write!(f, "remove-from-library={q}")
            }
            DataControlMsg::PlaylistRetain(q) => {
                write!(f, "playlist-retain={q}")
            }
            DataControlMsg::AddTag(m) => write!(f, "tag={m}"),
            DataControlMsg::RemoveTag(m) => write!(f, "untag={m}"),
        }
    }
}

impl FromArgStr for DataControlMsg {}

fn parse_path_list(list: &str) -> Result<Vec<PathBuf>, ArgError> {
    let mut res = vec![];
    let mut cur = String::new();
    let mut join = false;

    for s in list.split(',') {
        if join {
            cur += s;
            join = false;
            continue;
        }

        if s.is_empty() {
            join = true;
            cur.push(',');
            continue;
        }

        if !cur.is_empty() {
            res.push(PathBuf::from(mem::take(&mut cur)).canonicalize()?);
        }

        cur.clear();
        cur += s;
    }

    if !cur.is_empty() {
        res.push(PathBuf::from(mem::take(&mut cur)).canonicalize()?);
    }

    Ok(res)
}
