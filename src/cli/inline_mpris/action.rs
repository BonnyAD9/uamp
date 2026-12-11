use pareg::FromArgs;

use crate::{cli::inline_mpris::InlineMpris, core::Result};

#[derive(Debug, FromArgs)]
#[from_args(match start { "--" => break, })]
#[from_args(positional_guard)]
pub struct Action {
    #[from_args(option, positional, "-n", "--name")]
    player: Option<String>,
}

impl Action {
    pub fn act(self) -> Result<()> {
        let mut player = if let Some(p) = self.player {
            InlineMpris::connect(&p)?
        } else {
            InlineMpris::connect_uamp()?
        };

        player.mainloop()
    }
}
