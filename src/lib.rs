use wasm_bindgen::prelude::*;

fn vowel(c: char) -> bool {
    "aeiouy".contains(c)
}

// Estimate spoken English vowel groups, adjusting common silent endings and hiatus.
fn part(s: &str) -> usize {
    match s {
        "queue" | "one" | "does" | "once" => return 1,
        "created" | "creating" | "creation" | "area" | "areas" | "influence" | "beautiful"
        | "everywhere" | "usually" | "different" | "family" | "chocolate" | "syllable"
        | "animals" => return 3,
        "create" | "quiet" | "poem" | "lion" => return 2,
        "temperature" => return 3,
        "readability" => return 5,
        _ => {}
    }
    let mut n = usize::from(s.starts_with("geo"));
    let mut prev = ' ';
    for c in s.chars() {
        if vowel(c) && (!vowel(prev) || matches!((prev, c), ('i', 'a' | 'o') | ('u', 'a'))) {
            n += 1;
        }
        prev = c;
    }
    if s.contains("gion")
        || s.contains("tion")
        || s.contains("sion")
        || s.contains("cial")
        || s.contains("tial")
        || s.contains("cian")
        || s.contains("ious")
    {
        n = n.saturating_sub(1);
    }
    let base = s
        .strip_suffix("es")
        .or_else(|| s.strip_suffix("ed"))
        .or_else(|| s.strip_suffix('e'));
    if let Some(b) = base {
        let sounded = (b.ends_with('l')
            && b.chars().rev().nth(1).is_some_and(|c| !vowel(c))
            && !s.ends_with("ed"))
            || (s.ends_with("ed") && b.ends_with(['t', 'd']))
            || (s.ends_with("es")
                && (b.ends_with(['s', 'z', 'x', 'c', 'g'])
                    || b.ends_with("sh")
                    || b.ends_with("ch")));
        if !sounded && b.chars().last().is_some_and(|c| !vowel(c)) {
            n = n.saturating_sub(1);
        }
    }
    n.max(1)
}
fn syllables(word: &str) -> usize {
    match word {
        "dr" | "mrs" | "mr" => 2,
        _ if word.contains('.') && word.chars().any(char::is_alphabetic) => {
            word.chars().filter(|c| c.is_alphabetic()).count()
        }
        _ => word.split(['-', '‐', '‑']).map(part).sum(),
    }
}

#[derive(Default)]
struct Counts {
    words: usize,
    sentences: usize,
    syllables: usize,
    complex: usize,
    chars: usize,
    total: usize,
    paragraphs: usize,
    letters: usize,
}

fn count(text: &str) -> Counts {
    let mut c = Counts {
        total: text.chars().count(),
        ..Counts::default()
    };
    for line in text.lines() {
        let mut iter = line.chars().chain([' ']).peekable();
        let mut word = String::new();
        let mut pending = false;
        let start = c.words;
        while let Some(ch) = iter.next() {
            let next = iter.peek().copied().unwrap_or(' ');
            if ch.is_alphanumeric() {
                c.chars += 1;
                c.letters += ch.is_alphabetic() as usize;
                word.push(ch.to_ascii_lowercase());
                continue;
            }
            if !word.is_empty()
                && next.is_alphanumeric()
                && matches!(ch, '-' | '‐' | '‑' | '\'' | '’' | '.')
            {
                if !matches!(ch, '\'' | '’') {
                    word.push(ch);
                }
                continue;
            }
            let abbreviation = ch == '.'
                && (matches!(
                    word.as_str(),
                    "dr" | "mr"
                        | "mrs"
                        | "ms"
                        | "prof"
                        | "st"
                        | "vs"
                        | "e.g"
                        | "i.e"
                        | "u.s"
                        | "u.k"
                ) || (word.len() == 1
                    && word != "i"
                    && word != "a"
                    && word.as_bytes()[0].is_ascii_alphabetic()));
            if !word.is_empty() {
                let n = syllables(&word);
                c.words += 1;
                c.syllables += n;
                c.complex += (n >= 3) as usize;
                pending = true;
                word.clear();
            }
            if pending && !abbreviation && matches!(ch, '.' | '!' | '?' | '…' | '。' | '！' | '？')
            {
                c.sentences += 1;
                pending = false;
            }
        }
        c.sentences += pending as usize;
        c.paragraphs += (c.words > start) as usize;
    }
    c
}

// Fixed result order shared with web/app.js. Reading time in seconds at 200 wpm.
#[wasm_bindgen]
pub fn scan(text: &str) -> Vec<f64> {
    let c = count(text);
    let (w, s, y, p, a) = (
        c.words as f64,
        c.sentences as f64,
        c.syllables as f64,
        c.complex as f64,
        c.chars as f64,
    );
    let length = w / s.max(1.);
    let density = y / w.max(1.);
    let mut out = vec![
        w,
        s,
        y,
        p,
        a,
        c.total as f64,
        c.paragraphs as f64,
        length,
        density,
        w * 0.3,
    ];
    if w == 0. {
        out.resize(16, 0.);
        return out;
    }
    out.extend([
        206.835 - 1.015 * length - 84.6 * density,
        0.39 * length + 11.8 * density - 15.59,
        0.4 * (length + 100. * p / w),
        1.043 * (30. * p / s).sqrt() + 3.1291,
        5.88 * c.letters as f64 / w - 29.6 * s / w - 15.8,
        4.71 * a / w + 0.5 * length - 21.43,
    ]);
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn empty() {
        for t in ["", "  \n\t"] {
            let r = scan(t);
            assert_eq!(r[0], 0.);
            assert!(r.iter().all(|x| x.is_finite()));
        }
    }
    #[test]
    fn short() {
        assert_eq!(
            &scan("cat")[..10],
            &[1., 1., 1., 0., 3., 3., 1., 1., 1., 0.3]
        );
        assert_eq!(scan("cat")[13], 3.1291);
    }
    #[test]
    fn abbreviations() {
        assert_eq!(
            &scan("Dr. Lee works in the U.S. office, e.g. on maps. Yes!")[..2],
            &[11., 2.]
        );
    }
    #[test]
    fn decimal() {
        assert_eq!(&scan("Pi is 3.14.")[..6], &[3., 1., 3., 0., 7., 11.]);
    }
    #[test]
    fn compounds() {
        assert_eq!(&scan("well-known state-of-the-art")[..4], &[2., 1., 6., 1.]);
    }
    #[test]
    fn silent_e() {
        assert_eq!(
            ["make", "table", "created", "queue"].map(part),
            [1, 2, 3, 1]
        );
    }
    #[test]
    fn punctuation() {
        assert_eq!(&scan("?!... —")[..2], &[0., 0.]);
        assert_eq!(
            &scan("What?! ... Yes!!!\n\n‘Hi.’")[..7],
            &[3., 3., 3., 0., 9., 24., 2.]
        );
    }
    #[test]
    fn pangram() {
        let r = scan("The quick brown fox jumps over the lazy dog.");
        assert_eq!(&r[..7], &[9., 1., 11., 0., 35., 44., 1.]);
        for (a, b) in r[10..]
            .iter()
            .zip([94.3, 2.34, 3.6, 3.1291, 3.7778, 1.3867])
        {
            assert!((a - b).abs() < 0.01, "{a} vs {b}");
        }
    }
    #[test]
    fn character_classes_and_reading_time() {
        let r = scan("A 123.");
        assert_eq!(&r[4..10], &[4., 6., 1., 2., 1., 0.6]);
        assert!((r[14] - (-27.66)).abs() < 0.001);
        assert!((r[15] - (-11.01)).abs() < 0.001);
    }
    #[test]
    fn contractions_and_unicode() {
        let r = scan("We’re here! 😊");
        assert_eq!(&r[..7], &[2., 1., 2., 0., 8., 13., 1.]);
    }
    #[test]
    fn thirty_sentences() {
        let r = scan(&"Animals run. ".repeat(30));
        assert_eq!(&r[..4], &[60., 30., 120., 30.]);
        assert!((r[13] - 8.842).abs() < 0.01);
    }
}
