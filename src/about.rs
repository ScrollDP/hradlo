//! What the window "About Hradlo" shows: the version, the license and where to find more.
//! The page puts it together in `src/web/about.js`.

use crate::lang::pick;
use crate::web;

const AUTHOR: &str = "Petr Matoušek";
const LICENSE: &str = include_str!("../LICENSE");

/// The address behind a link of the window. The page sends only its name, so it can not open
/// anything else.
pub fn link(name: &str) -> Option<&'static str> {
    Some(match name {
        "website" => pick(
            "https://hradlo-app.github.io/hradlo/",
            "https://hradlo-app.github.io/hradlo/cs/",
            "https://hradlo-app.github.io/hradlo/de/",
        ),
        "source" => "https://github.com/hradlo-app/hradlo",
        "issues" => "https://github.com/hradlo-app/hradlo/issues",
        _ => return None,
    })
}

/// The system and the processor for which this Hradlo was built. The demo on the website has none.
fn system() -> Option<String> {
    let system = match std::env::consts::OS {
        "macos" => "macOS",
        "windows" => "Windows",
        "linux" => "Linux",
        _ => return None,
    };
    let processor = match std::env::consts::ARCH {
        "x86_64" => "x86-64",
        "aarch64" => "ARM64",
        other => other,
    };
    Some(format!("{system}, {processor}"))
}

pub fn json() -> serde_json::Value {
    let links = ["website", "source", "issues"].map(|n| (n.to_string(), link(n).into()));
    serde_json::json!({
        "version": env!("CARGO_PKG_VERSION"),
        "author": AUTHOR,
        "system": system(),
        "links": serde_json::Map::from_iter(links),
        "icon": web::ICON,
        "license": LICENSE,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn everything_is_there() {
        let about = json();
        assert_eq!(about["version"], env!("CARGO_PKG_VERSION"));
        assert!(about["system"].as_str().unwrap().contains(", "));
        for (name, address) in about["links"].as_object().unwrap() {
            assert_eq!(address.as_str(), link(name), "{name}");
            assert!(address.as_str().unwrap().starts_with("https://"), "{name}");
        }
        assert!(about["license"].as_str().unwrap().contains("Version 3"));
        assert_eq!(link("https://example.com/"), None);
    }
}
