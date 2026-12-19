mod song;
pub mod io;
mod song_id;
mod album;
mod artist;
mod tag;
pub mod utils;

use std::{collections::HashMap, ops::{Index, IndexMut}, path::{PathBuf}, sync::{RwLock, atomic::AtomicBool}};

use serde::{Deserialize, Serialize};

use crate::core2::library::utils::AddTmpSongsIterator;

pub use self::{song::*, song_id::*, album::*, tag::*, artist::*};

static LIBRARY: RwLock<Option<Library>> = RwLock::new(None);

#[derive(Debug, Serialize, Deserialize)]
pub struct Library {
    songs: Vec<Song>,
    tmp_songs: Vec<Song>,
    albums: HashMap<String, Album>,
    artists: HashMap<String, Artist>,
    tags: HashMap<String, Tag>,
    #[serde(skip, default)]
    changed: AtomicBool,
    #[serde(skip, default = "Song::deleted")]
    ghost: Song,
}

impl Library {
    pub fn r#use<T>(f: impl FnOnce(&Library) -> T) -> T {
        let lock = LIBRARY.read().unwrap();
        f(lock.as_ref().unwrap())
    }

    pub fn use_mut<T>(f: impl FnOnce(&mut Library) -> T) -> T {
        let mut lock = LIBRARY.write().unwrap();
        let lib = lock.as_mut().unwrap();
        lib.changed = AtomicBool::new(true);
        f(lib)
    }

    pub fn iter(&self) -> impl Iterator<Item = SongId> {
        self.songs
            .iter()
            .enumerate()
            .filter_map(|(i, s)| (!s.is_deleted()).then_some(SongId::norm(i)))
    }

    pub fn add_tmp_songs<I: IntoIterator<Item = Song>>(&mut self, songs: I) -> AddTmpSongsIterator<'_, I::IntoIter> {
        AddTmpSongsIterator::new(&mut self.tmp_songs, songs.into_iter())
    }

    pub fn add_tmp_song(&mut self, song: Song) -> SongId {
        self.add_tmp_songs([song]).next().unwrap()
    }
}

pub fn add_tmp_song(song: Song) -> SongId {
    Library::use_mut(|l| l.add_tmp_song(song))
}

pub fn add_tmp_path(path: impl Into<PathBuf>) -> SongId {
    let mut song = Song::with_path(path.into());
    io::read_tags(&mut song);
    add_tmp_song(song)
}

pub fn add_tmp_paths<P: Into<PathBuf>>(paths: impl IntoIterator<Item = P>) -> Vec<SongId> {
    let songs: Vec<_> = paths.into_iter().map(|p| {
        let mut song = Song::with_path(p.into());
        io::read_tags(&mut song);
        song
    }).collect();
    Library::use_mut(|l| l.add_tmp_songs(songs).collect())
}

impl Index<SongId> for Library {
    type Output = Song;
    fn index(&self, index: SongId) -> &Self::Output {
        if index.as_norm() >= self.songs.len() {
            let idx = index.as_tmp();
            if idx >= self.tmp_songs.len()
                || self.tmp_songs[idx].is_deleted()
            {
                &self.ghost
            } else {
                &self.tmp_songs[idx]
            }
        } else if self.songs[index.as_norm()].is_deleted() {
            &self.ghost
        } else {
            &self.songs[index.as_norm()]
        }
    }
}

impl IndexMut<SongId> for Library {
    fn index_mut(&mut self, index: SongId) -> &mut Song {
        if index.as_norm() >= self.songs.len() {
            let idx = index.as_tmp();
            if idx >= self.tmp_songs.len() || self.songs[idx].is_deleted()
            {
                &mut self.ghost
            } else {
                &mut self.tmp_songs[idx]
            }
        } else if self.songs[index.as_norm()].is_deleted() {
            &mut self.ghost
        } else {
            &mut self.songs[index.as_norm()]
        }
    }
}
