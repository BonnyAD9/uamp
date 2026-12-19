use std::{
    fmt::{Display, Write},
};

use pareg::{FromArg};
use serde::{Deserialize, Serialize};

//===========================================================================//
//                                   Public                                  //
//===========================================================================//

/// Describes how to add songs to a playlist.
#[derive(Copy, Clone, Debug, Serialize, Deserialize, PartialEq, Default, FromArg)]
#[arg(exact)]
pub enum AddPolicy {
    #[default]
    #[arg("-", "none")]
    None,
    /// Add songs to the end of the playlist.
    #[arg("e", "end")]
    End,
    /// Add songs after the current playing song.
    #[arg("n", "next")]
    Next,
    /// Mix the songs randomly after the currently playing song.
    #[arg("m", "mix", "mix-in")]
    MixIn,
}

impl Display for AddPolicy {
    fn fmt(&self, f: &mut std::fmt::Formatter<'_>) -> std::fmt::Result {
        match self {
            Self::None => f.write_char('-'),
            Self::End => f.write_char('e'),
            Self::Next => f.write_char('n'),
            Self::MixIn => f.write_char('m'),
        }
    }
}