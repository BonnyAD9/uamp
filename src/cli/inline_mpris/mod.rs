use std::{borrow::Cow, fmt::Write, io::Write as _, time::Duration};

use mpris::{PlaybackStatus, ProgressTick};
use termal::{
    codes, printc,
    raw::{
        Terminal,
        events::{Event, Key, KeyCode},
    },
    writec,
};

use crate::{
    cli::printers::pretty::vblock,
    core::{Error, Result, config},
    ext::duration_to_string,
};

mod action;

pub use self::action::*;

pub struct InlineMpris {
    player: Option<mpris::Player>,
    term: Terminal,
    exit: bool,
    errors: Vec<Error>,
    err_text: String,
    lines: usize,
    update: bool,
}

impl InlineMpris {
    const LINES: usize = 8;

    pub fn connect_uamp() -> Result<Self> {
        Self::connect(config::APP_ID)
    }

    pub fn connect(name: &str) -> Result<Self> {
        let pf = mpris::PlayerFinder::new()?;
        let player = pf.find_by_name(name)?;
        Ok(Self {
            player: Some(player),
            exit: false,
            errors: vec![],
            term: Terminal::stdio(),
            err_text: String::new(),
            lines: 0,
            update: false,
        })
    }

    pub fn mainloop(&mut self) -> Result<()> {
        termal::register_reset_on_panic();

        let r = termal::raw::raw_guard(true, || {
            printc!("{'nocur}");
            self.exit = false;

            let player = self.player.take().unwrap();
            let mut ticker = player.track_progress(0)?;

            while !self.exit {
                self.errors.clear();
                if let Err(e) = self.handle_events(&player) {
                    self.errors.push(e);
                }

                if self.update {
                    self.errors.extend(
                        ticker.force_refresh().err().map(|e| e.into()),
                    );
                }
                self.draw(ticker.tick());
            }

            self.player = Some(player);
            Ok(())
        });

        println!();
        termal::reset_terminal();
        r
    }

    fn handle_events(&mut self, player: &mpris::Player) -> Result<()> {
        const REFR_TIMEOUT: Duration = Duration::from_millis(100);

        let Some(evt) = self.term.read_timeout(REFR_TIMEOUT)? else {
            return Ok(());
        };

        match evt {
            Event::KeyPress(k) => self.handle_key(k, player),
            _ => Ok(()),
        }
    }

    fn handle_key(&mut self, key: Key, player: &mpris::Player) -> Result<()> {
        self.update = true;
        match key.code {
            KeyCode::Esc | KeyCode::Char('q') => self.exit = true,
            KeyCode::Char('y' | 'z') => player.previous()?,
            KeyCode::Char('x') => {
                player.seek_backwards(&Duration::from_secs(10))?
            }
            KeyCode::Char('c') | KeyCode::Space => player.play_pause()?,
            KeyCode::Char('v') => {
                player.seek_forwards(&Duration::from_secs(10))?
            }
            KeyCode::Char('b') => player.next()?,
            KeyCode::Char('k') => {
                self.err_text.clear();
            }
            _ => {
                self.update = false;
            }
        }

        Ok(())
    }

    fn draw(&mut self, info: ProgressTick) {
        self.exit |= info.player_quit;

        let meta = info.progress.metadata();

        let title = meta.title().unwrap_or("--");
        let artists = meta.artists();
        let artists: Cow<_> = if let Some(artists) = artists
            && !artists.is_empty()
        {
            artists.join(", ").into()
        } else {
            "--".into()
        };

        let album = meta.album_name().unwrap_or("--");
        let curd = info.progress.position();
        let cur = duration_to_string(curd, true);
        let totald = info.progress.length().unwrap_or(curd);
        let total: Cow<_> = info
            .progress
            .length()
            .map(|d| duration_to_string(d, true).into())
            .unwrap_or("--:--".into());

        let seek_pos =
            (curd.as_secs_f32() / totald.as_secs_f32() * 70.).round() as usize;
        let before = seek_pos;
        let (after, thumb) = if seek_pos == 70 {
            (0, "")
        } else {
            (69 - seek_pos, "#")
        };
        let state = match info.progress.playback_status() {
            PlaybackStatus::Paused => "|>",
            PlaybackStatus::Playing => "||",
            PlaybackStatus::Stopped => "|>",
        };

        let by_from_off = 80_usize.saturating_sub(
            artists.chars().count() + album.chars().count() + 9,
        ) / 2;

        let volume = info.progress.current_volume();
        let vtop = vblock(((volume * 16.) as usize).saturating_sub(8));
        let vbot = vblock(((volume * 16.) as usize).min(8));
        let vol = (volume * 100.).round() as u32;
        let playlist = "?/?";
        let disc_track: Cow<_> =
            match (meta.track_number(), meta.disc_number()) {
                (Some(t), Some(d)) => format!("<{t}-{d}>").into(),
                (Some(t), None) => format!("<{t}>").into(),
                _ => "<>".into(),
            };

        let mt = codes::move_up!(self.lines);

        if !self.errors.is_empty() {
            self.err_text.clear();
            self.lines = self.errors.len() + Self::LINES + 1;
            for e in self.errors.drain(..) {
                _ = writec!(self.err_text, "\r\n{'r}error: {'_}{e}");
            }
        } else {
            if self.err_text.is_empty() {
                self.lines = Self::LINES;
            }
        }

        printc!(
            "{mt}\r{'e_}{'bold y}{title: ^80}{'_}\r
{n: >by_from_off$}{'gr}by {'dc}{artists} {'gr}from {'dm}{album}\r

     {'w}{cur: <27}{'_ bold}<||{'y}{state: ^10}{'_fg}||>{'_ w}{total: >27}{'_}\r
    {'bold}[{'_ y}{n:=>before$}{'w bold}{thumb}{'_ gr}{n:->after$}{'_ bold}]{'_}\r
{n: >72}{'u} {'_}\r
               {'gr}{playlist: ^50}       {'_}{vtop}{'_}\r
               {'gr}{disc_track: ^50}v: {vol: >3} {'_ u}{vbot}{'_}\r
{'gr}q zxcvb{'_}{}",
            self.err_text,
            n = "",
        );
        _ = self.term.flush();
    }
}
