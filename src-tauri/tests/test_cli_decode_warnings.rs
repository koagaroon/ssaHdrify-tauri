//! Decode quality must remain visible after a successful or failed CLI operation.

use std::fs;
use std::path::{Path, PathBuf};
use std::process::{Command, Output};

mod common;
use common::TestTempDir;

const ASS: &str = include_str!("fixtures/utf8.ass");
const NO_FONT_ASS: &str = "[Script Info]\nScriptType: v4.00+\n\n[V4+ Styles]\nFormat: Name, Fontname\n\n[Events]\nFormat: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text\n";

fn temp_dir(label: &str) -> TestTempDir {
    TestTempDir::new("ssahdrify-cli-decode", label)
}

fn write_ass(root: &Path, content: &str, malformed: bool) -> (PathBuf, Vec<u8>) {
    let path = root.join("episode.ass");
    let mut bytes = b"\xef\xbb\xbf".to_vec();
    bytes.extend_from_slice(content.as_bytes());
    bytes.extend_from_slice(b"\n; source comment: ");
    bytes.extend_from_slice(if malformed { b"\xff" } else { b"valid" });
    bytes.push(b'\n');
    fs::write(&path, &bytes).unwrap();
    (path, bytes)
}

fn run(args: &[&str], input: &Path, json: bool) -> Output {
    let mut command = Command::new(env!("CARGO_BIN_EXE_ssahdrify-cli"));
    command.args(["--lang", "en"]);
    if json {
        command.arg("--json");
    }
    command.args(args).arg(input).output().unwrap()
}

fn check_standalone(args: &[&str], content: &str) {
    for malformed in [false, true] {
        for json in [false, true] {
            let root = temp_dir("standalone");
            let (input, before) = write_ass(&root, content, malformed);
            let output = run(args, &input, json);
            let stdout = String::from_utf8_lossy(&output.stdout);
            let stderr = String::from_utf8_lossy(&output.stderr);
            assert_eq!(
                output.status.success(),
                !malformed,
                "{args:?}: {stdout}\n{stderr}"
            );
            if json {
                let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
                assert_eq!(report["written"], usize::from(!malformed), "{report}");
                assert_eq!(report["failed"], usize::from(malformed), "{report}");
                let warnings = report["results"][0]["warnings"].as_array();
                assert_eq!(
                    warnings.map_or(0, Vec::len),
                    usize::from(malformed),
                    "{report}"
                );
                if malformed {
                    assert!(
                        warnings.unwrap()[0].as_str().unwrap().contains("malformed"),
                        "{report}"
                    );
                    assert!(report["results"][0]["error"]
                        .as_str()
                        .unwrap()
                        .contains("--input-encoding"));
                    assert_eq!(fs::read_dir(&root).unwrap().count(), 1, "no output on loss");
                }
            } else {
                assert_eq!(
                    stderr.matches("malformed").count(),
                    usize::from(malformed),
                    "{stderr}"
                );
                if malformed {
                    assert!(stderr.contains("--input-encoding"), "{stderr}");
                    assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
                }
            }
            assert_eq!(fs::read(&input).unwrap(), before);
            fs::remove_dir_all(root).unwrap();
        }
    }
}

#[test]
fn hdr_reports_lossy_decode_in_human_and_json_output() {
    check_standalone(&["hdr", "--eotf", "pq"], ASS);
}

#[test]
fn shift_reports_lossy_decode_in_both_template_paths() {
    check_standalone(&["shift", "--offset", "+1s"], ASS);
    check_standalone(
        &[
            "shift",
            "--offset",
            "+1s",
            "--output-template",
            "{name}.{format}.ass",
        ],
        ASS,
    );
}

#[test]
fn embed_reports_lossy_decode_without_font_warnings() {
    check_standalone(&["--no-cache", "embed", "--no-system-fonts"], NO_FONT_ASS);
}

#[test]
fn chain_reports_one_decode_warning_for_multiple_steps() {
    for malformed in [false, true] {
        let root = temp_dir("chain");
        let (input, before) = write_ass(&root, ASS, malformed);
        let output = run(
            &[
                "chain", "hdr", "--eotf", "pq", "+", "shift", "--offset", "+1s",
            ],
            &input,
            false,
        );
        let stdout = String::from_utf8_lossy(&output.stdout);
        let stderr = String::from_utf8_lossy(&output.stderr);
        assert_eq!(output.status.success(), !malformed, "{stdout}\n{stderr}");
        assert_eq!(
            stderr.matches("malformed").count(),
            usize::from(malformed),
            "{stderr}"
        );
        if malformed {
            assert!(stderr.contains("--input-encoding"), "{stderr}");
            assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
        }
        assert_eq!(fs::read(&input).unwrap(), before);
        fs::remove_dir_all(root).unwrap();
    }
}

#[test]
fn diagnose_fonts_keeps_decode_warning_separate_from_font_qa() {
    let root = temp_dir("diagnose");
    let (input, before) = write_ass(&root, NO_FONT_ASS, true);
    let output = run(
        &["--no-cache", "diagnose-fonts", "--no-system-fonts"],
        &input,
        true,
    );
    assert!(
        output.status.success(),
        "{}",
        String::from_utf8_lossy(&output.stderr)
    );
    let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["warningCount"], 1, "{report}");
    assert_eq!(
        report["files"][0]["warnings"].as_array().unwrap().len(),
        1,
        "{report}"
    );
    assert_eq!(report["qa"]["status"], "complete", "{report}");
    assert_eq!(fs::read(&input).unwrap(), before);
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn failed_conversion_retains_its_decode_warning() {
    let root = temp_dir("failed");
    let (input, before) = write_ass(&root, "not subtitle content", true);
    let output = run(&["shift", "--offset", "+1s"], &input, true);
    assert!(!output.status.success());
    let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
    assert_eq!(report["failed"], 1, "{report}");
    assert_eq!(
        report["results"][0]["warnings"].as_array().unwrap().len(),
        1,
        "{report}"
    );
    assert!(!root.join("episode.shifted.ass").exists());
    assert_eq!(fs::read(&input).unwrap(), before);
    fs::remove_dir_all(root).unwrap();
}

#[test]
fn short_gbk_can_also_be_valid_utf8_and_needs_an_explicit_choice() {
    for args in [
        &["shift", "--offset", "+1s"][..],
        &[
            "chain", "shift", "--offset", "+1s", "+", "shift", "--offset", "+1s",
        ][..],
    ] {
        for auto in [true, false] {
            let root = temp_dir("gbk-choice");
            let input = root.join("episode.srt");
            let content = b"1\r\n00:00:01,000 --> 00:00:02,000\r\n\xd0\xbb\xd0\xbb\r\n";
            fs::write(&input, content).unwrap();
            let mut operation = if auto {
                vec![]
            } else {
                vec!["--input-encoding", "gbk"]
            };
            operation.extend_from_slice(args);
            let result = run(&operation, &input, true);
            assert!(
                result.status.success(),
                "{} {}",
                String::from_utf8_lossy(&result.stdout),
                String::from_utf8_lossy(&result.stderr)
            );
            let report: serde_json::Value = serde_json::from_slice(&result.stdout).unwrap();
            let row = &report["results"][0];
            assert_eq!(
                row["encoding"],
                if auto { "UTF-8" } else { "GBK" },
                "{report}"
            );
            let warnings = row["warnings"]
                .as_array()
                .map_or(&[][..], |items| &items[..]);
            assert_eq!(warnings.len(), usize::from(auto), "{report}");
            if auto {
                assert!(warnings[0].as_str().unwrap().contains("--input-encoding"));
            } else {
                let saved = fs::read_to_string(row["output"].as_str().unwrap()).unwrap();
                assert!(saved.contains("谢谢"), "{saved}");
                assert!(!saved.contains("лл"));
            }
            assert_eq!(fs::read(input).unwrap(), content);
        }
    }
}

#[test]
fn invalid_label_or_conflicting_bom_never_writes() {
    let root = temp_dir("encoding-validation");
    let (input, before) = write_ass(&root, ASS, false);
    for value in ["unknown-codec", "replacement", "UTF-32", "GBK"] {
        let output = run(
            &["hdr", "--eotf", "pq", "--input-encoding", value],
            &input,
            false,
        );
        assert!(!output.status.success(), "{value}");
        assert_eq!(fs::read_dir(&root).unwrap().count(), 1);
        assert_eq!(fs::read(&input).unwrap(), before);
    }
}

#[test]
fn font_diagnostics_honor_the_encoding_override() {
    let root = temp_dir("diagnostics-input");
    let input = root.join("episode.ass");
    let mut data = NO_FONT_ASS.as_bytes().to_vec();
    data.extend_from_slice(b"; \xd0\xbb\xd0\xbb\n");
    fs::write(&input, data).unwrap();
    for value in ["auto", "gbk"] {
        let result = run(
            &[
                "--no-cache",
                "diagnose-fonts",
                "--no-system-fonts",
                "--input-encoding",
                value,
            ],
            &input,
            true,
        );
        assert!(
            result.status.success(),
            "{}",
            String::from_utf8_lossy(&result.stderr)
        );
        let report: serde_json::Value = serde_json::from_slice(&result.stdout).unwrap();
        assert_eq!(
            report["warningCount"],
            usize::from(value == "auto"),
            "{report}"
        );
    }
}

#[test]
fn forced_input_is_used_by_hdr_and_embed_with_diagnostics() {
    for args in [
        &["hdr", "--eotf", "pq"][..],
        &["--no-cache", "embed", "--no-system-fonts"][..],
    ] {
        let root = temp_dir("diagnostic-override");
        let input = root.join("episode.ass");
        let mut data = NO_FONT_ASS.as_bytes().to_vec();
        data.extend_from_slice(b"; \xd0\xbb\xd0\xbb\n");
        fs::write(&input, &data).unwrap();
        let mut operation = args.to_vec();
        operation.extend_from_slice(&["--diagnose=full", "--input-encoding", "GBK"]);
        let output = run(&operation, &input, true);
        let report: serde_json::Value = serde_json::from_slice(&output.stdout).unwrap();
        assert!(output.status.success(), "{report}");
        assert!(report["diagnostics"].is_object(), "{report}");
        let row = &report["results"][0];
        assert_eq!(row["encoding"], "GBK", "{report}");
        let written = fs::read_to_string(row["output"].as_str().unwrap()).unwrap();
        assert!(written.contains("谢谢"), "{written}");
        assert_eq!(fs::read(input).unwrap(), data);
    }
}

#[test]
fn explicit_wrong_decoder_cannot_destroy_an_existing_output() {
    let root = temp_dir("lossy-overwrite");
    let input = root.join("episode.srt");
    let output = root.join("episode.shifted.srt");
    let source = b"1\n00:00:01,000 --> 00:00:02,000\n\xc4\xe3\xba\xc3\n";
    fs::write(&input, source).unwrap();
    fs::write(&output, "previous output").unwrap();
    let rejected = run(
        &[
            "shift",
            "--input-encoding",
            "UTF-8",
            "--offset",
            "+1s",
            "--overwrite",
        ],
        &input,
        true,
    );
    assert!(!rejected.status.success());
    let report: serde_json::Value = serde_json::from_slice(&rejected.stdout).unwrap();
    assert!(
        report["results"][0]["error"]
            .as_str()
            .unwrap()
            .contains("lossy"),
        "{report}"
    );
    assert_eq!(fs::read_to_string(&output).unwrap(), "previous output");
    let accepted = run(
        &[
            "shift",
            "--input-encoding",
            "GBK",
            "--offset",
            "+1s",
            "--overwrite",
        ],
        &input,
        true,
    );
    assert!(
        accepted.status.success(),
        "{}",
        String::from_utf8_lossy(&accepted.stdout)
    );
    assert!(fs::read_to_string(&output).unwrap().contains("你好"));
    assert_eq!(fs::read(input).unwrap(), source);
}
