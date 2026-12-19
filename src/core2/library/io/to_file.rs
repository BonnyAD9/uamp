use std::{collections::HashMap, io::Write};

use crate::core2::library::{Album, Artist, Library, Song, SongId, Tag};

pub fn write_library_to(l: &Library, out: &mut impl Write) {
    todo!()
}

struct LibraryWriter<'a> {
    lib: &'a Library,
    out: Vec<u8>,
    album_map: HashMap<&'a str, u32>,
    artist_map: HashMap<&'a str, u32>,
}

impl<'a> LibraryWriter<'a> {
    fn write_header1(&mut self) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +---------------------------------------------------------------+
        // | "uampLIBR"                                                    |
        // +-------------------------------+-------------------------------+
        // | version: 0x1                  |
        // +-------------------------------+

        self.out.extend(b"uampLIBR");
        self.out.extend(1_u32.to_le_bytes());
    }

    fn write_header2(&mut self) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        //                                 +-------------------------------+
        //                                 | Album count                   |
        // +-------------------------------+-------------------------------+
        // | Artist count                  | Song count                    |
        // +-------------------------------+-------------------------------+
        // | Tmp song count                | Tag count                     |
        // +-------------------------------+-------------------------------+

        self.write_word(self.lib.tags.len());
        self.write_word(self.lib.artists.len());
        self.write_word(self.lib.albums.len());
        self.write_word(self.lib.songs.len());
        self.write_word(self.lib.tmp_songs.len());
    }

    fn write_word(&mut self, w: usize) {
        self.out.extend((w as u32).to_le_bytes());
    }

    fn write_song_bitmap(&mut self, songs: &[Song]) {
        for c in songs.chunks(8) {
            let mut b = 0;
            for (i, s) in c.iter().enumerate() {
                b |= (!s.is_deleted() as u8) << i;
            }
            self.out.push(b);
        }
    }

    fn write_song_ids(&mut self, sids: &[SongId]) {
        for s in sids {
            self.out.extend((s.raw_val() as i32).to_le_bytes());
        }
    }

    fn write_album(&mut self, a: &'a Album) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +-------------------------------+-------------------------------+
        // | Song count                    | Songs                         |
        // +-------------------------------+                               :
        // :                                                               :
        // +---------------------------------------------------------------+                    
        // | Name                                                          |
        // :                                                               :
        // +---------------------------------------------------------------+
        let id = self.album_map.len();
        self.album_map.insert(&a.name, id as u32);

        self.write_word(a.songs.len());
        self.write_song_ids(&a.songs);
        self.out.extend(a.name.as_bytes());
        self.out.push(0);
    }

    fn write_artist(&mut self, a: &'a Artist) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +-------------------------------+-------------------------------+
        // | Album count                   | Singles Count                 |
        // +-------------------------------+-------------------------------+
        // | Albums                                                        |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Singles                                                       |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Name                                                          |
        // :                                                               :
        // +---------------------------------------------------------------+
        let id = self.artist_map.len();
        self.artist_map.insert(&a.name, id as u32);

        self.write_word(a.albums.len());
        self.write_word(a.singles.len());
        for a in &a.albums {
            self.out.extend(self.album_map[a.as_str()].to_le_bytes());
        }
        self.write_song_ids(&a.singles);
        self.out.extend(a.name.as_bytes());
        self.out.push(0);
    }
    
    fn write_song(&mut self, s: &Song) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +-------------------------------+-------------------------------+
        // | Artist count                  | Track                         |
        // +-------------------------------+-------------------------------+
        // | Disc                          | Year                          |
        // +-------------------------------+-------------------------------+
        // | Length secs                                                   |
        // +-------------------------------+-------------------------------+
        // | Length nanos                  | Genres count                  |
        // +-------------------------------+-------------------------------+
        // | Artists                                                       |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Path                                                          |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Title                                                         |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Genres                                                        |
        // :                                                               :
        // +---------------------------------------------------------------+

        self.write_word(s.artists.len());
        self.out.extend(s.track.unwrap_or_default().to_le_bytes());
        self.out.extend(s.year.unwrap_or_default().to_le_bytes());
        
        let len = s.length.unwrap_or_default();
        self.out.extend(len.as_secs().to_le_bytes());
        self.out.extend(len.subsec_nanos().to_le_bytes());

        self.write_word(s.genres.len());
        
        for a in &s.artists {
            self.out.extend(self.artist_map[a.as_str()].to_le_bytes());
        }

        self.out.extend(s.path.as_os_str().as_encoded_bytes());
        self.out.push(0);
        self.out.extend(s.title.as_ref().map(String::as_bytes).unwrap_or_default());
        self.out.push(0);
        
        for g in &s.genres {
            self.out.extend(g.as_bytes());
            self.out.push(0);
        }
    }

    fn write_tmp_song(&mut self, s: &Song) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +-------------------------------+-------------------------------+
        // | Artist count                  | Track                         |
        // +-------------------------------+-------------------------------+
        // | Disc                          | Year                          |
        // +-------------------------------+-------------------------------+
        // | Length secs                                                   |
        // +-------------------------------+-------------------------------+
        // | Length nanos                  | Genres count                  |
        // +-------------------------------+-------------------------------+
        // | Tags count                    | Path                          |
        // +-------------------------------+                               :
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Title                                                         |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Artists                                                       |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Album                                                         |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Album artist                                                  |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Genres                                                        |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Tags                                                          |
        // :                                                               :
        // +---------------------------------------------------------------+

        todo!();
    }

    fn write_tag(&mut self, t: &'a Tag) {
        // 0       1       2       3       4       5       6       7       
        // 0123456701234567012345670123456701234567012345670123456701234567
        // +-------------------------------+-------------------------------+
        // | Flags                         | Song cnt                      |
        // +-------------------------------+-------------------------------+
        // | Song ids                                                      |
        // :                                                               :
        // +---------------------------------------------------------------+
        // | Name                                                          |
        // :                                                               :
        // +---------------------------------------------------------------+
        self.out.extend((t.hidden as u32).to_le_bytes());
        self.write_word(t.songs.len());
        self.write_song_ids(&t.songs);
        self.out.extend(t.name.as_bytes());
        self.out.push(0);
    }

    fn write_tags(&mut self) {
        for t in self.lib.tags.values() {
            self.write_tag(t);
        }
    }
}