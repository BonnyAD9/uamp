use std::{collections::BTreeSet, num::{NonZeroI32, NonZeroU32}, path::{Path, PathBuf}, sync::Arc, time::Duration};

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Song {
    /// Path to the song file.
    pub(super) path: PathBuf,
    /// True if the song is deleted, deleted songs should be skipped in all
    /// all cases, and should be removed from all collections.
    deleted: bool,
    
    /// Title/Name of the song.
    pub title: Option<String>,
    /// The main artist in the song.
    pub artists: Vec<String>,
    /// The album of the song.
    pub album: Option<String>,
    /// Artist responsible for the album.
    pub album_artist: Option<String>,
    /// The track number in the album.
    pub track: Option<NonZeroU32>,
    /// The disc number in the album.
    pub disc: Option<NonZeroU32>,
    /// The year of release.
    pub year: Option<NonZeroI32>,
    /// The duration/length of the track.
    pub length: Option<Duration>,
    /// The genre of the song.
    pub genres: Vec<String>,
    /// Tags of the song
    pub tags: BTreeSet<String>,
}

impl Song {
    pub fn with_path(path: PathBuf) -> Self {
        Self::new(false, path)
    }

    pub fn deleted() -> Self {
        Self::new(true, PathBuf::new())
    }
    
    fn new(deleted: bool, path: PathBuf) -> Self {
        Self {
            path,
            title: None,
            artists: vec![],
            album: None,
            album_artist: None,
            track: None,
            disc: None,
            year: None,
            length: None,
            genres: vec![],
            tags: BTreeSet::new(),
            deleted,
        }
    }

    pub fn path(&self) -> &Path {
        &self.path
    }

    pub fn is_deleted(&self) -> bool {
        self.deleted
    }
}
