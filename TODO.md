# TODO
## Fixes
- Push doesn't change playback state (continue playing).

## Potential issues
- Don't send song paths to client.
- Migrate off of astral-tokio-tar.
- Save changes with swap files.

## Optimizations
- Avoid redundant tag information in library when saving to json.

## Refactor
- Transition from json.
- Refactor cli code with new pareg features.
- Migrate off of tokio.

## Features
- Sort by album artist.
- Proper support for multidisc albums.
- Importing playlists.
- Optional statistics (playtime for each song)
- Generic CLI interface (checks if instance runs, if not realizes without it)
- Custom format for listing songs.
- TUI
- Tag editor
- GUI
- Grououping by albums and artists
- Add support for xspf.

# known issues
- When playlist obruptly ends (calling `ns` on last song or `end-playlist`),
  the play buffer is not flushed will play part of the last song.
- Mpris integration often doesn't show image. Seems to happen at random. (maybe
  try providing lower resolution?)
- When output device doesn't support required sample rate, aliasing may occur.
  (this doesn't happen on any normal system).
