mod playlist;
mod add_policy;
mod sink_wrapper;

use std::sync::{RwLock, atomic::AtomicBool};

use serde::{Deserialize, Serialize};

use crate::{core::player::Playback, core2::player::sink_wrapper::SinkWrapper};

pub use self::{playlist::*, add_policy::*};

#[derive(Debug, Serialize, Deserialize)]
pub struct Player {
    playlist: Playlist,
    playlist_stack: Vec<Playlist>,
    volume: f32,
    mute: bool,
    
    #[serde(skip)]
    playback: Playback,
    #[serde(skip)]
    inner: SinkWrapper,
    #[serde(skip)]
    change: AtomicBool,
}