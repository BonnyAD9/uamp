use std::{mem, num::NonZero, time::Duration};

use log::{error, info, warn};
use ratag::{DataType, TagStore, read_tag_from_file, trap};

use crate::core2::library::song::Song;

/// Read tags from file into a song.
/// 
/// Errors are aproprietely logged.
/// 
/// # Returns
/// `true` if the file seems to be audio file, otherwise `false`.
pub fn read_tags(song: &mut Song) -> bool {
    let path = mem::take(&mut song.path);
    let mut tag = SongReader { song };

    let res = read_tag_from_file(&path, &mut tag, &trap::Skip);
    song.path = path;
    let res = match res {
        Ok(_) => true,
        Err(ratag::Error::NoTag) => {
            info!("No tag in file `{}`.", song.path().display());
            false
        }
        Err(e @ ratag::Error::Unsupported(_)) => {
            warn!("Unsupported tag feature in `{}`: {e}", song.path().display());
            true
        }
        Err(e) => {
            error!("Failed to read tags from file `{}`: {e}", song.path().display());
            !matches!(e, ratag::Error::Io(_))
        }
    };

    // TODO: Probe for length with symph and decoder plugins.

    res
}

struct SongReader<'a> {
    song: &'a mut Song,
}

impl<'a> TagStore for SongReader<'a> {
    fn stores_data(&self, typ: DataType) -> bool {
        matches!(
            typ,
            DataType::Title
                | DataType::Artists
                | DataType::Album
                | DataType::AlbumArtist
                | DataType::Track
                | DataType::Disc
                | DataType::Year
                | DataType::Length
                | DataType::Genres
        )
    }

    fn set_title(&mut self, title: String) {
        if !title.is_empty() {
            self.song.title = Some(title);
        }
    }

    fn set_artists(&mut self, artists: Vec<String>) {
        if !artists.is_empty() {
            self.song.artists = artists;
        }
    }

    fn set_album(&mut self, album: String) {
        if !album.is_empty() {
            self.song.album = Some(album);
        }
    }

    fn set_album_artist(&mut self, artist: String) {
        if !artist.is_empty() {
            self.song.album_artist = Some(artist);
        }
    }

    fn set_track(&mut self, track: u32) {
        if track != 0 {
            self.song.track = NonZero::new(track);
        }
    }

    fn set_disc(&mut self, disc: u32) {
        if disc != 0 {
            self.song.disc = NonZero::new(disc);
        }
    }

    fn set_year(&mut self, year: i32) {
        self.song.year = NonZero::new(year);
    }

    fn set_length(&mut self, length: Duration) {
        self.song.length = Some(length);
    }

    fn set_genres(&mut self, genres: Vec<String>) {
        if !genres.is_empty() {
            self.song.genres = genres;
        }
    }
}