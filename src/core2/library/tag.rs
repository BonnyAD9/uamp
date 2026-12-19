use serde::{Deserialize, Serialize};

use crate::{core2::library::SongId};

#[derive(Debug, Serialize, Deserialize)]
pub struct Tag {
    pub name: String,
    pub songs: Vec<SongId>,
    pub hidden: bool,
}

impl Tag {
    pub fn new(name: impl Into<String>, hidden: bool) -> Self {
        Self {
            name: name.into(),
            hidden,
            songs: vec![],
        }
    }

    pub fn visible(name: impl Into<String>) -> Self {
        Self::new(name, false)
    }

    pub fn hidden(name: impl Into<String>) -> Self {
        Self::new(name, true)
    }
}