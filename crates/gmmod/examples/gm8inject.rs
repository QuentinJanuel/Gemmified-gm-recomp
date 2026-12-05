//! Adds GML to an object's event in a GameMaker 8 game, for debugging (a probe that writes
//! what the game does to a file, say):
//!   cargo run --release -p gmmod --example gm8inject -- <game.exe> <out.exe> <object> <event> <sub> <code>
//! `event` and `sub` as GameMaker 8 numbers them (step 3, sub 0 step / 1 begin / 2 end).
use gmmod::gm8::{Entry, Gm8, Object};

fn main() -> Result<(), String> {
    let a: Vec<String> = std::env::args().collect();
    if a.len() != 7 {
        return Err("usage: gm8inject <game.exe> <out.exe> <object> <event> <sub> <code>".into());
    }
    let exe = std::fs::read(&a[1]).map_err(|e| e.to_string())?;
    let mut g = Gm8::parse(&exe)?;
    let kind: usize = a[4].parse().map_err(|_| "bad event")?;
    let sub: u32 = a[5].parse().map_err(|_| "bad sub")?;
    let names = g.objects.names()?;
    let mut n = 0;
    for (i, name) in names.iter().enumerate() {
        if name.as_deref() == Some(a[3].as_bytes()) {
            let mut o = Object::parse(&g.objects.entries[i].content()?)?.ok_or("empty object slot")?;
            o.add_code(kind, sub, a[6].as_bytes());
            g.objects.entries[i] = Entry::Content(o.content());
            n += 1;
        }
    }
    if n == 0 {
        return Err(format!("no object called {}", a[3]));
    }
    std::fs::write(&a[2], g.write()).map_err(|e| e.to_string())?;
    eprintln!("{n} object(s) changed");
    Ok(())
}
