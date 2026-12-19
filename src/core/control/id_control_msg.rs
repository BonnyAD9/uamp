use std::sync::Arc;

use serde::Deserialize;

use crate::core::{
    Error, Msg, Origin, Result, UampApp,
    config::{Config, ConfigMsg},
    library::SongId,
    player::Playlist,
    server::{
        SubMsg,
        sub::{self, InsertIntoPlaylist, PlaylistJump, RemoveFromPlaylist},
    },
};

#[derive(Debug, Deserialize)]
pub enum IdControlMsg {
    SetPlaylist {
        songs: Vec<SongId>,
        position: usize,
        play: bool,
    },
    PushPlaylist {
        songs: Vec<SongId>,
        position: usize,
        play: bool,
    },
    InsertIntoPlaylist {
        songs: Vec<SongId>,
        /// Position at which to insert.
        position: usize,
        /// Playlist index in playlist stack.
        playlist: usize,
    },
    RemoveFromPlaylist {
        ranges: Vec<[usize; 2]>,
        playlist: usize,
    },
    SetConfig(serde_json::Value),
    /// This does nothing if songs is empty. It is not possible to have empty
    /// tag.
    AddTag {
        hidden: Option<bool>,
        name: Arc<str>,
        songs: Vec<SongId>,
    },
    RemoveTag {
        name: Arc<str>,
        songs: Vec<SongId>,
    },
}

impl IdControlMsg {
    pub fn min_origin(&self) -> Origin {
        match self {
            Self::SetConfig(c) => Config::min_update_origin(c),
            _ => Origin::Remote,
        }
    }
}

impl UampApp {
    pub fn id_control_event(
        &mut self,
        event: IdControlMsg,
    ) -> Result<Vec<Msg>> {
        match event {
            IdControlMsg::SetPlaylist {
                mut songs,
                position,
                play,
            } => {
                songs.retain(|s| !self.library[s].is_deleted());
                self.player.play_playlist(
                    &mut self.library,
                    Playlist::new(songs, position),
                    play,
                );
                self.client_update_set_playlist(|a| {
                    SubMsg::SetPlaylist(a.into())
                });
            }
            IdControlMsg::PushPlaylist {
                mut songs,
                position,
                play,
            } => {
                songs.retain(|s| !self.library[s].is_deleted());
                self.player.push_playlist(
                    &mut self.library,
                    Playlist::new(songs, position),
                    play,
                );
                self.client_update_set_playlist(|a| {
                    SubMsg::PushPlaylist(a.into())
                });
            }
            IdControlMsg::InsertIntoPlaylist {
                mut songs,
                position,
                playlist,
            } => {
                let Some(plist) = self.player.get_playlist_mut(playlist)
                else {
                    return Error::invalid_operation()
                        .msg("Invalid playlist index.")
                        .err();
                };
                if position > plist.len() {
                    return Error::invalid_operation()
                        .msg("Invalid position within playlist.")
                        .err();
                }
                songs.retain(|s| !self.library[s].is_deleted());
                plist.insert(position, &songs);
                self.client_update(SubMsg::InsertIntoPlaylist(
                    InsertIntoPlaylist::new(songs, position, playlist),
                ));
            }
            IdControlMsg::RemoveFromPlaylist {
                mut ranges,
                playlist,
            } => {
                ranges.sort_by_key(|[s, _]| *s);
                let new_playing = self.player.remove_ranges(
                    &mut self.library,
                    playlist,
                    ranges.iter().map(|[s, e]| *s..*e),
                )?;
                self.client_update(SubMsg::RemoveFromPlaylist(
                    RemoveFromPlaylist::new(ranges, playlist),
                ));
                if new_playing {
                    self.client_update(SubMsg::PlaylistJump(
                        PlaylistJump::new(&self.player),
                    ));
                }
            }
            IdControlMsg::SetConfig(cfg) => {
                return Ok(vec![ConfigMsg::Set(cfg).into()]);
            }
            IdControlMsg::AddTag {
                hidden,
                name,
                mut songs,
            } => {
                songs.retain(|s| !self.library[s].is_deleted());
                if songs.is_empty() {
                    return Ok(vec![]);
                }
                self.library.add_tag(hidden, name.clone(), &songs);
                self.client_update(SubMsg::AddTag(
                    sub::AddTag::new(hidden, name, songs).into(),
                ));
            }
            IdControlMsg::RemoveTag { name, songs } => {
                if songs.is_empty() {
                    return Ok(vec![]);
                }
                self.library.remove_tag(&name, &songs);
                self.client_update(SubMsg::RemoveTag(
                    sub::RemoveTag::new(name, songs).into(),
                ));
            }
        }
        Ok(vec![])
    }
}
