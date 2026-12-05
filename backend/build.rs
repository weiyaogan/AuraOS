fn main() {
    tauri_build::build();

    // Auto-detect frontend asset filenames so we never hardcode Vite hashes.
    let manifest_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"));
    let dist_dir = manifest_dir.join("../frontend/dist/assets");

    let mut js_file: Option<String> = None;
    let mut css_file: Option<String> = None;

    if let Ok(entries) = std::fs::read_dir(&dist_dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Some(name) = path.file_name().and_then(|n| n.to_str()) {
                if name.ends_with(".js") && !name.ends_with(".map") && name.starts_with("index-") {
                    js_file = Some(name.to_string());
                } else if name.ends_with(".css") && name.starts_with("index-") {
                    css_file = Some(name.to_string());
                }
            }
        }
    }

    let js_file = js_file.expect("No index-*.js found in frontend/dist/assets");
    let css_file = css_file.expect("No index-*.css found in frontend/dist/assets");

    // Read the CSS and JS files
    let css_path = dist_dir.join(&css_file);
    let js_path = dist_dir.join(&js_file);
    let css = std::fs::read_to_string(&css_path).expect("Failed to read CSS file");
    let js = std::fs::read_to_string(&js_path).expect("Failed to read JS file");

    // Build the complete HTML document with embedded CSS and JS.
    // Write to a standalone HTML file inside frontend/dist/assets/ so that
    // relative JS imports (e.g. ./firebaseAuthProvider-*.js) resolve correctly
    // against Tauri's tauri://localhost/assets/ protocol.
    let html = format!(
        "<!DOCTYPE html><html><head><meta charset=\"UTF-8\"><meta name=\"viewport\" content=\"width=device-width, initial-scale=1.0\"><title>AuraOS</title><style>{}</style></head><body><div id=\"root\"></div><script type=\"module\">{}</script></body></html>",
        css, js
    );

    let html_path = manifest_dir.join("../frontend/dist/assets/standalone.html");
    std::fs::write(&html_path, &html).expect("Failed to write standalone HTML");

    // Build-time validation: every asset referenced by the bundled JS must exist
    // alongside standalone.html so WebView2 can load them via Tauri's internal
    // protocol. This catches missing assets at build time rather than producing
    // a blank WebView2 screen at runtime.
    validate_assets(&dist_dir, &js);

    // Write the file path to generated_assets.rs (main.rs converts to file: URL)
    let file_path = html_path.display().to_string().replace('\\', "/");
    let generated = format!("pub const APP_PATH: &str = \"{}\";\n", file_path);

    let src_dir = manifest_dir.join("src");
    std::fs::write(src_dir.join("generated_assets.rs"), generated).unwrap();

    println!("cargo:rerun-if-changed={}", dist_dir.display());
}

/// Build-time validation: scan the bundled JS for relative asset references
/// (e.g. ./firebaseAuthProvider-*.js) and verify each referenced file exists
/// alongside standalone.html. This catches missing assets at build time rather
/// than producing a blank WebView2 screen at runtime.
fn validate_assets(dist_dir: &std::path::Path, js: &str) {
    // Simple scan for relative asset references like "./foo.js" or "./foo.css"
    let mut pos = 0;
    while let Some(start) = js[pos..].find("./") {
        let abs_pos = pos + start;
        let end = js[abs_pos..]
            .find(|c: char| c == '"' || c == '\'' || c == ' ' || c == ';')
            .unwrap_or(js.len() - abs_pos);
        let ref_str = &js[abs_pos..abs_pos + end];

        // Only check file references
        if ref_str.ends_with(".js")
            || ref_str.ends_with(".css")
            || ref_str.ends_with(".png")
            || ref_str.ends_with(".jpg")
            || ref_str.ends_with(".jpeg")
            || ref_str.ends_with(".gif")
            || ref_str.ends_with(".svg")
            || ref_str.ends_with(".woff")
            || ref_str.ends_with(".woff2")
        {
            let asset_path = dist_dir.join(&ref_str[2..]); // strip "./"
            if !asset_path.exists() {
                eprintln!(
                    "[BUILD WARNING] Referenced asset not found: {}. This may cause a blank WebView2 screen.",
                    asset_path.display()
                );
            } else {
                eprintln!("[BUILD INFO] Asset OK: {}", asset_path.display());
            }
        }

        pos = abs_pos + end;
    }
}
