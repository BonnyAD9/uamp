use crate::core2::library::SongId;

#[derive(Debug)]
pub struct Artist {
    pub name: String,
    pub albums: Vec<String>,
    pub singles: Vec<SongId>,
}

impl Artist {
    pub fn new(name: String) -> Self {
        Self {
            name,
            albums: vec![],
            singles: vec![],
        }
    }
}