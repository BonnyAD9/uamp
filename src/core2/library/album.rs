use serde::{Deserialize, Serialize};

use crate::core2::library::SongId;

#[derive(Debug, Clone, Serialize, Deserialize)]
pub struct Album {
    pub artist: String,
    pub name: String,
    pub songs: Vec<SongId>,
}

impl Album {
    pub fn new(artist: String, name: String) -> Self {
        Self {
            artist,
            name,
            songs: vec![],
        }
    }
}