use serde::{Deserialize, Serialize};
use std::{cell::Cell, collections::HashMap, path::PathBuf, sync::{RwLock, atomic::AtomicBool}, time::Duration};
use uamp_proc::{
    JsonValueClassify, JsonValueUpdate, PartialClone, TrackChange,
};

use crate::{
    core::{
        Alias, ControlFunction, Error, Origin, Result,
        config::{AutoTag, Change, Version},
        query::Base,
    },
    env::{RunType, install},
    ext::Wrap,
};

mod auto_tag;
mod song_pos_save;
pub mod default;
mod cache_size;

pub use self::{auto_tag::*, song_pos_save::*, cache_size::*};

static CONFIG: RwLock<Option<Config>> = RwLock::new(None);

#[derive(
    Debug,
    Serialize,
    Deserialize,
    JsonValueUpdate,
    PartialClone,
    JsonValueClassify,
)]
#[serde(
    tag = "$schema",
    rename = "https://raw.githubusercontent.com/BonnyAD9/uamp/master/other/json_schema/config_schema.json"
)]
#[json_value_update(
    Result<Change>,
    k => return Error::invalid_value().reason(format!("Unknown setting key `{k}`.")).err(),
    Change::empty(),
)]
#[partial_clone(
    pub,
    ConfigClone,
    #[derive(Debug, Clone, Serialize, Deserialize)]
)]
#[class_type(Origin)]
#[class_default(Origin::Local)]
#[allow(clippy::duplicated_attributes)]
pub struct Config {
    #[serde(default = "default::version")]
    #[class(Origin::Internal)]
    pub version: Option<Version>,

    // Fields passed by reference
    /// Folders where to look for songs.
    #[serde(default = "default::search_paths")]
    #[class(Origin::Local)]
    pub search_paths: Vec<PathBuf>,

    /// Path to library data file.
    #[serde(default = "default::library_path")]
    #[value_change(Change::LIBRARY_PATH)]
    #[class(Origin::Internal)]
    pub library_path: Option<PathBuf>,

    /// Path to player data file.
    #[serde(default = "default::player_path")]
    #[value_change(Change::PLAYER_PATH)]
    #[class(Origin::Internal)]
    pub player_path: Option<PathBuf>,

    /// Path to uamp cache folder
    #[serde(default = "default::cache_path")]
    #[value_change(Change::CACHE_PATH)]
    #[class(Origin::Internal)]
    pub cache_path: PathBuf,

    /// File extensions that will be used to recognize audio files.
    #[serde(default = "default::audio_extensions")]
    #[value_change(Change::AUDIO_EXTENSIONS)]
    #[class(Origin::Local)]
    pub audio_extensions: Vec<String>,

    /// Address of server that is used to control uamp.
    #[serde(default = "default::server_address")]
    #[value_change(Change::SERVER_ADDRESS)]
    #[class(Origin::Internal)]
    pub server_address: String,

    /// Aliases for groups of control actions.
    #[serde(default = "default::control_aliases")]
    #[class(Origin::Local)]
    pub control_aliases: HashMap<String, ControlFunction>,

    /// This will be used as playlist end action if the end action
    /// is not set.
    #[serde(default)]
    pub default_playlist_end_action: Option<Alias>,

    /// Determines how uamp will self update.
    #[serde(default)]
    #[class(Origin::Internal)]
    pub update_mode: install::UpdateMode,

    /// Determines the repository fro which uamp will update.
    #[serde(default = "default::update_remote")]
    #[class(Origin::Internal)]
    pub update_remote: String,

    #[serde(default = "default::skin")]
    #[value_change(Change::SKIN)]
    #[class(Origin::Internal)]
    pub skin: PathBuf,

    #[serde(default)]
    #[class(Origin::Internal)]
    pub web_client_command: Option<String>,

    #[serde(default = "default::plugin_folders")]
    #[class(Origin::Internal)]
    pub plugin_folders: Vec<PathBuf>,

    #[serde(default = "default::auto_tags")]
    pub auto_tags: Vec<AutoTag>,

    #[serde(default = "default::default_base")]
    pub default_base: Base,

    // fields passed by value:
    /// When enabled uamp will sort only by the primary attribute.
    #[serde(default)]
    pub simple_sorting: bool,

    /// When enabled, uamp will start playing immidietly when it
    /// starts.
    #[serde(default)]
    pub play_on_start: bool,

    /// When disabled the currently playing song will be inserted to
    /// the first position in playlist after shuffling.
    #[serde(default = "default::shuffle_current")]
    pub shuffle_current: bool,

    /// Determines whether to recursively traverse directories when
    /// searching for new songs.
    #[serde(default = "default::recursive_search")]
    #[value_change(Change::RECURSIVE_SEARCH)]
    pub recursive_search: bool,

    /// When enabled, uamp will automatically look for new songs
    /// immidietly when it starts.
    #[serde(default = "default::update_library_on_start")]
    pub update_library_on_start: bool,

    /// When enbled, non existing songs will be removed from library
    /// when looking for new songs.
    #[serde(default = "default::remove_missing_on_load")]
    pub remove_missing_on_load: bool,

    /// Determines how much the volumes changes with volume up/down
    /// message.
    #[serde(default = "default::volume_jump")]
    pub volume_jump: f32,

    /// Determines whether the playback position is saved.
    #[serde(default = "default::save_playback_pos")]
    pub save_playback_pos: SongPosSave,

    /// Determines how often uamp automatically saves its state.
    #[serde(default = "default::save_timeout")]
    pub save_timeout: Option<Wrap<Duration>>,

    /// Sets length of the volume fade of song on play/pause.
    #[serde(default = "default::fade_play_pause")]
    #[value_change(Change::FADE_PLAY_PAUSE)]
    pub fade_play_pause: Wrap<Duration>,

    /// Enable/Disable gapless playback.
    #[serde(default = "default::gapless")]
    #[value_change(Change::GAPLESS)]
    pub gapless: bool,

    /// Detemines how much uamp seeks with fast forward/rewind
    #[serde(default = "default::seek_jump")]
    pub seek_jump: Wrap<Duration>,

    /// The port of the server that is used to control uamp.
    #[serde(default = "default::port")]
    #[value_change(Change::PORT)]
    #[class(Origin::Internal)]
    pub port: u16,

    /// Determines how old must logs be so that they are
    /// automatically deleted.
    #[serde(default = "default::delete_logs_after")]
    #[class(Origin::Local)]
    pub delete_logs_after: Wrap<Duration>,

    /// Enable/Disable server that is used to control uamp. Server
    /// is sometimes forced to be enabled and so this has somtimes
    /// no effect.
    #[serde(default = "default::enable_server")]
    #[value_change(Change::ENABLE_SERVER)]
    #[class(Origin::Local)]
    pub enable_server: bool,

    /// When jumping to the start of the song, if the command is
    /// issued again within this time, previous song will be played.
    #[serde(default)]
    pub previous_timeout: Option<Wrap<Duration>>,

    /// If this is true, clients will try to lookup images.
    #[serde(default = "default::client_image_lookup")]
    pub client_image_lookup: bool,

    /// If enabled, uamp will integrate with the system.
    ///
    /// This is implemented only on linux (unix) using mpris.
    #[serde(default = "default::system_player")]
    #[value_change(Change::SYSTEM_PLAYER)]
    #[class(Origin::Local)]
    pub system_player: bool,

    /// If true, uamp will automatically restart when its binary
    /// changes.
    #[serde(default = "default::auto_restart")]
    #[value_change(Change::AUTO_RESTART)]
    #[class(Origin::Local)]
    pub auto_restart: bool,

    /// The run type to use by default.
    #[serde(default = "default::default_run_type")]
    pub default_run_type: RunType,

    #[serde(default = "default::allow_remote_access")]
    #[value_change(Change::ALLOW_REMOTE_ACCESS)]
    #[class(Origin::Local)]
    pub allow_remote_access: bool,

    // fields that aren't serialized
    #[serde(skip_serializing, default = "default::config_path")]
    #[class(Origin::Internal)]
    pub config_path: Option<PathBuf>,

    #[serde(skip_serializing, default)]
    #[no_update]
    #[no_clone]
    pub force_server: Option<bool>,

    // attributes for the auto field
    #[serde(skip)]
    #[no_update]
    #[no_clone]
    changed: AtomicBool,
}

impl Config {
    pub fn r#use<T>(f: impl FnOnce(&Config) -> T) -> T {
        let lock = CONFIG.read().unwrap();
        f(lock.as_ref().unwrap())
    }

    pub fn use_mut<T>(f: impl FnOnce(&mut Config) -> T) -> T {
        let mut lock = CONFIG.write().unwrap();
        let conf = lock.as_mut().unwrap();
        conf.changed = true.into();
        f(conf)
    }
    
    /// Creates new config with the given config path
    pub fn new<P>(config_path: Option<P>) -> Self
    where
        P: Into<PathBuf>,
    {
        Config {
            config_path: config_path.map(|p| p.into()),
            ..Default::default()
        }
    }

    pub fn get_cache_cover_path(&self, size: CacheSize) -> PathBuf {
        self.cache_path.join(format!("cover{size}"))
    }

    pub fn should_start_server(&self) -> bool {
        self.force_server.unwrap_or(self.enable_server)
    }

    pub fn min_update_origin(up: &serde_json::Value) -> Origin {
        let serde_json::Value::Object(obj) = up else {
            return Origin::Local;
        };

        Self::classify(obj)
    }
}

pub fn get_cache_cover_path(size: CacheSize) -> PathBuf {
    Config::r#use(|c| c.get_cache_cover_path(size))
}

pub(super) fn update(up: serde_json::Value) -> Result<Change> {
    let serde_json::Value::Object(obj) = up else {
        return Err(Error::invalid_value().reason("Expected json object."));
    };

    Config::use_mut(|c| c.update_from_json_object(obj))
}

impl Default for Config {
    fn default() -> Self {
        Config {
            config_path: default::config_path(),
            changed: AtomicBool::new(true),
            ..serde_json::from_str("{}").unwrap()
        }
    }
}