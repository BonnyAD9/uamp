use crate::core2::library::{Song, SongId};

pub struct AddTmpSongsIterator<'a, I: Iterator<Item = Song>> {
    dst: &'a mut Vec<Song>,
    pos: usize,
    src: I,
}

impl<'a, I: Iterator<Item = Song>> AddTmpSongsIterator<'a, I> {
    pub fn new(dst: &'a mut Vec<Song>, src: I) -> Self {
        Self { dst, pos: 0, src }
    }
}

impl<'a, I: Iterator<Item = Song>> Iterator for AddTmpSongsIterator<'a, I> {
    type Item = SongId;

    fn next(&mut self) -> Option<Self::Item> {
        let song = self.src.next()?;
        while self.pos < self.dst.len() {
            if self.dst[self.pos].is_deleted() {
                self.dst[self.pos] = song;
                let res = SongId::tmp(self.pos);
                self.pos += 1;
                return Some(res);
            }
            self.pos += 1;
        }
        
        let res = SongId::tmp(self.pos);
        self.pos += 1;
        self.dst.push(song);
        Some(res)
    }
}

impl<'a, I: Iterator<Item = Song>> Drop for AddTmpSongsIterator<'a, I> {
    fn drop(&mut self) {
        let Some(mut song) = self.src.next() else {
            return;
        };

        while self.pos < self.dst.len() {
            if self.dst[self.pos].is_deleted() {
                self.dst[self.pos] = song;
                let Some(s) = self.src.next() else {
                    return;
                };
                song = s;
            }
            self.pos += 1;
        }

        self.dst.push(song);
        self.dst.extend(&mut self.src);
    }
}