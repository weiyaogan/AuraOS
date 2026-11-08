**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Program Files\Microsoft Visual Studio\18\Community>cd /d C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>git pull --ff-only origin main
remote: Enumerating objects: 15, done.
remote: Counting objects: 100% (15/15), done.
remote: Compressing objects: 100% (5/5), done.
remote: Total 10 (delta 7), reused 7 (delta 5), pack-reused 0 (from 0)
Unpacking objects: 100% (10/10), 2.94 KiB | 100.00 KiB/s, done.
From https://github.com/weiyaogan/AuraOS
 * branch            main       -> FETCH_HEAD
   5e92113..4ac944a  main       -> origin/main
Updating 5e92113..4ac944a
Fast-forward
 backend/src/system_info.rs |   13 +-
 gpt.md                     | 1934 ++++++--------------------------------------
 2 files changed, 237 insertions(+), 1710 deletions(-)

C:\Users\weiyao\AuraOS>git log -1 --oneline
4ac944a (HEAD -> main, origin/main, origin/HEAD) Merge remote-tracking branch 'origin/main'

C:\Users\weiyao\AuraOS>cargo check --manifest-path backend\Cargo.toml --target x86_64-pc-windows-msvc --all-targets
   Compiling proc-macro2 v1.0.107
   Compiling unicode-ident v1.0.27
   Compiling quote v1.0.47
   Compiling serde_core v1.0.229
   Compiling icu_normalizer_data v2.4.0
    Checking windows-link v0.2.1
   Compiling parking_lot_core v0.9.12
   Compiling icu_properties_data v2.4.0
   Compiling thiserror v2.0.21
   Compiling fastrand v2.5.0
   Compiling zmij v1.0.23
   Compiling stable_deref_trait v1.2.1
   Compiling smallvec v1.16.4
   Compiling serde v1.0.229
   Compiling typeid v1.0.3
   Compiling phf_shared v0.13.1
   Compiling autocfg v1.5.1
   Compiling ident_case v1.0.1
   Compiling erased-serde v0.4.11
   Compiling strsim v0.11.1
   Compiling windows-sys v0.61.2
   Compiling anyhow v1.0.104
   Compiling new_debug_unreachable v1.0.6
   Compiling precomputed-hash v0.1.1
   Compiling serde_json v1.0.154
   Compiling getrandom v0.4.3
   Compiling phf_generator v0.13.1
    Checking cfg-if v1.0.5
   Compiling percent-encoding v2.3.2
   Compiling find-msvc-tools v0.1.15
   Compiling phf_codegen v0.13.1
   Compiling bitflags v2.13.2
   Compiling dtoa v1.0.11
   Compiling shlex v2.0.1
   Compiling form_urlencoded v1.2.2
   Compiling tendril v0.5.1
   Compiling selectors v0.38.0
   Compiling indexmap v1.9.3
   Compiling camino v1.2.6
   Compiling servo_arc v0.4.3
   Compiling rustc-hash v2.1.3
   Compiling dtoa-short v0.3.5
   Compiling cc v1.11.0
   Compiling deranged v0.5.9
   Compiling bit-vec v0.8.0
   Compiling schemars v0.8.22
   Compiling hashbrown v0.12.3
   Compiling libc v0.2.191
   Compiling tauri-utils v2.10.2
   Compiling parking_lot v0.12.5
   Compiling dyn-clone v1.0.20
   Compiling bit-set v0.8.0
   Compiling foldhash v0.2.0
    Checking memchr v2.8.3
    Checking itoa v1.0.18
    Checking windows-strings v0.5.1
   Compiling string_cache v0.9.0
    Checking windows-result v0.4.1
   Compiling version_check v0.9.5
    Checking pin-project-lite v0.2.17
    Checking bytes v1.12.1
    Checking litemap v0.8.3
    Checking utf_types v1.0.0
   Compiling syn v3.0.9
   Compiling syn v2.0.119
   Compiling string_cache_codegen v0.6.1
   Compiling time v0.3.55
    Checking once_cell v1.21.4
    Checking writeable v0.6.4
    Checking scopeguard v1.2.0
    Checking utf8_iter v1.1.0
    Checking lock_api v0.4.14
   Compiling crossbeam-utils v0.8.23
   Compiling crc32fast v1.5.4
   Compiling static_vcruntime v3.0.0
    Checking http v1.5.0
    Checking windows-threading v0.2.1
    Checking equivalent v1.0.3
    Checking fnv v1.0.7
    Checking hashbrown v0.17.1
   Compiling time-macros v0.2.32
    Checking num-conv v0.2.2
    Checking log v0.4.35
    Checking time-core v0.1.9
   Compiling web_atoms v0.2.6
    Checking powerfmt v0.2.1
    Checking tracing-core v0.1.36
   Compiling generic-array v0.14.7
   Compiling cookie v0.18.2
   Compiling typenum v1.20.1
   Compiling semver v1.0.28
   Compiling serde_spanned v1.1.2
   Compiling toml_datetime v1.1.2+spec-1.1.0
   Compiling uuid v1.29.0
   Compiling rustc_version v0.4.1
    Checking indexmap v2.14.2
   Compiling toml v1.2.0+spec-1.1.0
    Checking tracing v0.1.44
    Checking base64 v0.23.1
   Compiling cfb v0.14.0
   Compiling serde-untagged v0.1.9
    Checking raw-window-handle v0.6.2
   Compiling winapi-util v0.1.11
   Compiling winreg v0.56.0
   Compiling dirs-sys v0.5.0
    Checking aho-corasick v1.1.5
    Checking windows-version v0.1.7
   Compiling dirs v7.0.0
    Checking alloc-no-stdlib v3.0.0
    Checking regex-syntax v0.8.11
    Checking futures-core v0.3.34
    Checking crossbeam-channel v0.5.17
   Compiling same-file v1.0.6
    Checking alloc-stdlib v0.3.0
   Compiling walkdir v2.5.0
   Compiling vswhom-sys v0.1.3
    Checking web-time v1.1.0
    Checking dunce v1.0.5
    Checking mio v1.2.4
    Checking socket2 v0.6.5
    Checking winnow v1.0.5
    Checking siphasher v1.0.4
    Checking brotli-decompressor v6.2.0
   Compiling flate2 v1.1.10
   Compiling crypto-common v0.1.7
   Compiling infer v0.22.0
   Compiling block-buffer v0.10.4
    Checking quick-xml v0.42.0
    Checking unicode-segmentation v1.13.3
    Checking toml_writer v1.2.0+spec-1.1.0
    Checking toml_parser v1.1.5+spec-1.1.0
    Checking futures-sink v0.3.34
    Checking option-ext v0.2.0
   Compiling digest v0.10.7
   Compiling png v0.18.1
   Compiling byteorder v1.5.0
    Checking ctor v1.0.13
   Compiling tauri-runtime v2.12.2
   Compiling muda v0.20.0
   Compiling wry v0.57.1
    Checking glob v0.3.4
   Compiling cpufeatures v0.2.17
   Compiling getrandom v0.3.4
    Checking brotli v9.1.1
   Compiling tauri-runtime-wry v2.12.3
   Compiling tray-icon v0.25.1
    Checking slab v0.4.12
   Compiling sha2 v0.10.9
    Checking futures-channel v0.3.34
    Checking softbuffer v0.4.8
    Checking mime v0.3.18
    Checking window-vibrancy v0.8.1
   Compiling ring v0.17.14
    Checking futures-io v0.3.34
   Compiling vswhom v0.1.0
   Compiling windows_x86_64_msvc v0.52.6
   Compiling embed-resource v3.0.12
    Checking futures-task v0.3.34
    Checking heck v0.5.0
    Checking regex-automata v0.4.18
   Compiling rustversion v1.0.23
    Checking zeroize v1.9.1
    Checking simd-adler32 v0.3.10
    Checking http-body v1.1.0
    Checking getrandom v0.2.17
   Compiling serde_derive_internals v0.29.1
    Checking untrusted v0.9.0
   Compiling httparse v1.10.1
   Compiling tauri-winres v0.3.7
    Checking rustls-pki-types v1.15.1
    Checking adler2 v2.0.1
   Compiling num-traits v0.2.19
   Compiling crossbeam-epoch v0.9.21
    Checking tower-service v0.3.3
   Compiling rustls v0.23.46
    Checking atomic-waker v1.1.2
   Compiling windows_x86_64_msvc v0.48.5
    Checking try-lock v0.2.5
   Compiling ico v0.6.0
    Checking miniz_oxide v0.9.1
    Checking windows-targets v0.52.6
    Checking want v0.3.2
    Checking rand_core v0.10.1
   Compiling crossbeam-deque v0.8.8
   Compiling synstructure v0.14.0
   Compiling darling_core v0.24.1
   Compiling windows_x86_64_msvc v0.53.1
    Checking subtle v2.6.1
    Checking miniz_oxide v0.8.9
    Checking fdeflate v0.3.7
    Checking sync_wrapper v1.0.2
    Checking windows-registry v0.6.1
   Compiling rayon-core v1.13.0
    Checking psl-types v2.0.11
   Compiling litrs v1.0.1
    Checking tower-layer v0.3.3
   Compiling multiversion_no_op v1.0.0
    Checking core_detect v1.0.0
    Checking ipnet v2.12.2
    Checking pxfm v0.1.30
   Compiling winapi v0.3.9
    Checking simdutf8 v0.1.5
    Checking windows-targets v0.48.5
    Checking webpki-roots v1.0.11
    Checking cpufeatures v0.3.1
   Compiling ntapi v0.4.3
   Compiling rfd v0.17.2
    Checking bytemuck v1.25.2
    Checking byteorder-lite v0.1.0
    Checking error-code v3.4.0
    Checking ryu v1.0.23
    Checking chacha20 v0.10.2
    Checking windows-sys v0.48.0
   Compiling encoding_rs v0.8.44
    Checking clipboard-win v5.4.3
    Checking windows-targets v0.53.5
    Checking windows-sys v0.59.0
    Checking windows-core v0.52.0
    Checking http-body-util v0.1.5
    Checking base64 v0.22.1
    Checking either v1.19.0
    Checking windows-sys v0.60.2
    Checking rand v0.10.3
    Checking open v5.4.5
    Checking shared_child v1.1.2
   Compiling document-features v0.2.12
    Checking os_pipe v1.2.3
    Checking data-url v0.3.2
    Checking rayon v1.12.0
    Checking regex v1.13.1
    Checking tempfile v3.27.0
    Checking windows v0.52.0
    Checking dirs-sys v0.4.1
    Checking dirs v5.0.1
   Compiling phf_macros v0.13.1
   Compiling derive_more-impl v2.1.1
   Compiling schemars_derive v0.8.22
   Compiling windows-interface v0.59.3
   Compiling windows-implement v0.60.2
   Compiling webview2-com-macros v0.8.1
   Compiling serialize-to-javascript-impl v0.1.2
   Compiling zerofrom-derive v0.1.8
   Compiling yoke-derive v0.8.4
   Compiling serde_derive v1.0.229
   Compiling zerovec-derive v0.11.7
   Compiling displaydoc v0.2.7
   Compiling thiserror-impl v2.0.21
   Compiling cssparser-macros v0.7.1
   Compiling tokio-macros v2.7.2
   Compiling futures-macro v0.3.34
   Compiling serde_repr v0.1.21
    Checking rustls-webpki v0.103.16
    Checking windows-core v0.62.2
   Compiling phf v0.13.1
    Checking tokio v1.54.1
    Checking futures-util v0.3.34
   Compiling darling_macro v0.24.1
   Compiling derive_more v2.1.1
   Compiling cssparser v0.37.0
    Checking windows-future v0.3.2
    Checking windows-numerics v0.3.1
    Checking windows-collections v0.3.2
   Compiling darling v0.24.1
   Compiling zerofrom v0.1.8
   Compiling webview2-com-sys v0.39.1
   Compiling markup5ever v0.39.0
   Compiling serde_with_macros v3.24.0
   Compiling yoke v0.8.4
   Compiling html5ever v0.39.0
    Checking windows v0.62.2
   Compiling zerovec v0.11.9
   Compiling zerotrie v0.2.5
   Compiling dom_query v0.28.0
   Compiling serde_with v3.24.0
    Checking tinystr v0.8.5
    Checking potential_utf v0.1.6
   Compiling icu_collections v2.4.0
   Compiling icu_locale_core v2.4.0
    Checking dpi v0.1.2
    Checking jsonptr v0.7.1
    Checking plist v1.10.3
    Checking keyboard-types v0.8.3
    Checking serialize-to-javascript v0.1.2
    Checking serde_urlencoded v0.7.1
    Checking keyboard-types v0.7.0
    Checking moxcms v0.8.1
    Checking futures-executor v0.3.34
   Compiling cargo-platform v0.1.9
   Compiling cargo_toml v1.0.1
    Checking futures v0.3.34
   Compiling cargo_metadata v0.19.2
    Checking json-patch v4.2.0
    Checking global-hotkey v0.8.0
    Checking icu_provider v2.4.0
    Checking icu_normalizer v2.4.0
    Checking icu_properties v2.4.0
    Checking idna_adapter v1.2.2
    Checking idna v1.1.0
    Checking url v2.5.8
    Checking publicsuffix v2.3.0
    Checking image v0.25.10
    Checking urlpattern v0.6.0
    Checking cookie_store v0.22.1
    Checking tokio-util v0.7.20
    Checking tower v0.5.3
    Checking tokio-rustls v0.26.6
    Checking tower-http v0.6.11
    Checking h2 v0.4.20
    Checking arboard v3.7.0
    Checking hyper v1.12.0
    Checking hyper-util v0.1.21
    Checking hyper-rustls v0.27.10
    Checking reqwest v0.12.28
   Compiling tauri-plugin v2.7.2
   Compiling tauri-build v2.7.4
   Compiling tauri-codegen v2.7.4
   Compiling tauri v2.12.5
   Compiling tauri-macros v2.7.4
   Compiling tauri-plugin-fs v2.7.1
   Compiling tauri-plugin-process v2.4.0
   Compiling tauri-plugin-global-shortcut v2.4.1
   Compiling tauri-plugin-shell v2.6.0
   Compiling tauri-plugin-dialog v2.8.4
   Compiling tauri-plugin-notification v2.8.0
   Compiling tauri-plugin-http v2.8.3
   Compiling tauri-plugin-clipboard-manager v2.5.0
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
    Checking sysinfo v0.30.13
    Checking tao v0.37.2
    Checking tauri-winrt-notification v0.8.1
    Checking notify-rust v4.18.2
    Checking webview2-com v0.39.1
warning: unused import: `Disks`
 --> src\system_info.rs:3:15
  |
3 | use sysinfo::{Disks, System};
  |               ^^^^^
  |
  = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:849:9
    |
849 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:967:9
    |
967 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1082:9
     |
1082 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1229:9
     |
1229 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1394:9
     |
1394 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused variable: `cpus`
   --> src\system_info.rs:211:5
    |
211 |     cpus: &[sysinfo::Cpu],
    |     ^^^^ help: if this is intentional, prefix it with an underscore: `_cpus`
    |
    = note: `#[warn(unused_variables)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:888:48
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
888 |         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FL...
    |                                                ^^^^^^ unnecessary `unsafe` block
    |
    = note: `#[warn(unused_unsafe)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:899:22
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
899 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
    |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:906:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
906 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:912:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
912 |                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:918:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
918 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, No...
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:927:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
927 |                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1001:17
     |
1001 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1018:54
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1018 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1021:17
     |
1021 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1022:17
     |
1022 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1033:22
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1033 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1040:26
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1040 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1116:17
     |
1116 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1135:54
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1135 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1138:17
     |
1138 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1139:17
     |
1139 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1147:22
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1147 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1155:26
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1155 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1157:27
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1157 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1172:58
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1172 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1184:26
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1184 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1190:30
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1190 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1192:31
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1192 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1263:17
     |
1263 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1280:54
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1280 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1283:17
     |
1283 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1284:17
     |
1284 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1297:22
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1297 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1308:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1308 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1309:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1309 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1310:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1310 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1311:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1311 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1428:17
     |
1428 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1445:54
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1445 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1448:17
     |
1448 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1449:17
     |
1449 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1460:22
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1460 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1472:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1472 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1473:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1473 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1474:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1474 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1475:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1475 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1476:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1476 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

error[E0382]: borrow of moved value: `enumerator`
    --> src\system_info.rs:1599:27
     |
1592 |     let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM...
     |         ---------- move occurs because `enumerator` has type `windows::Win32::System::Wmi::IEnumWbemClassObject`, which does not implement the `Copy` trait
...
1597 |     loop {
     |     ---- inside of this loop
1598 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
1599 |         let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                           ^^^^^^^^^^ value borrowed here after move
...
1621 |             std::mem::drop(enumerator);
     |                            ---------- value moved here, in previous iteration of loop
     |
help: consider moving the expression out of the loop so it is only moved once
     |
1597 ~     let mut value = std::mem::drop(enumerator);
1598 ~     loop {
1599 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
 ...
1621 |             std::mem::drop(object);
1622 ~             value;
     |
help: consider cloning the value if the performance cost is acceptable
     |
1621 |             std::mem::drop(enumerator.clone());
     |                                      ++++++++

warning: unused variable: `free_space`
    --> src\system_info.rs:1616:17
     |
1616 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`

warning: unused variable: `size`
    --> src\system_info.rs:1617:17
     |
1617 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1618:17
     |
1618 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
     |                 ^^ help: if this is intentional, prefix it with an underscore: `_fs`

For more information about this error, try `rustc --explain E0382`.
warning: `auraos` (bin "auraos") generated 52 warnings (1 duplicate)
error: could not compile `auraos` (bin "auraos") due to 1 previous error; 52 warnings emitted
warning: build failed, waiting for other jobs to finish...
warning: `auraos` (bin "auraos" test) generated 52 warnings (51 duplicates)
error: could not compile `auraos` (bin "auraos" test) due to 1 previous error; 52 warnings emitted

C:\Users\weiyao\AuraOS>cargo test --manifest-path backend\Cargo.toml --target x86_64-pc-windows-msvc -- --test-threads=1
   Compiling windows-link v0.2.1
   Compiling serde_core v1.0.229
   Compiling cfg-if v1.0.5
   Compiling smallvec v1.16.4
   Compiling zerofrom v0.1.8
   Compiling memchr v2.8.3
   Compiling stable_deref_trait v1.2.1
   Compiling itoa v1.0.18
   Compiling pin-project-lite v0.2.17
   Compiling bytes v1.12.1
   Compiling writeable v0.6.4
   Compiling litemap v0.8.3
   Compiling utf_types v1.0.0
   Compiling once_cell v1.21.4
   Compiling percent-encoding v2.3.2
   Compiling scopeguard v1.2.0
   Compiling icu_properties_data v2.4.0
   Compiling icu_normalizer_data v2.4.0
   Compiling crossbeam-utils v0.8.23
   Compiling thiserror v2.0.21
   Compiling hashbrown v0.17.1
   Compiling equivalent v1.0.3
   Compiling windows-sys v0.61.2
   Compiling yoke v0.8.4
   Compiling windows-result v0.4.1
   Compiling windows-strings v0.5.1
   Compiling parking_lot_core v0.9.12
   Compiling lock_api v0.4.14
   Compiling form_urlencoded v1.2.2
   Compiling windows-threading v0.2.1
   Compiling fnv v1.0.7
   Compiling zmij v1.0.23
   Compiling utf8_iter v1.1.0
   Compiling time-core v0.1.9
   Compiling zerovec v0.11.9
   Compiling zerotrie v0.2.5
   Compiling log v0.4.35
   Compiling num-conv v0.2.2
   Compiling powerfmt v0.2.1
   Compiling tracing-core v0.1.36
   Compiling parking_lot v0.12.5
   Compiling windows-core v0.62.2
   Compiling raw-window-handle v0.6.2
   Compiling http v1.5.0
   Compiling base64 v0.23.1
   Compiling libc v0.2.191
   Compiling aho-corasick v1.1.5
   Compiling indexmap v2.14.2
   Compiling windows-version v0.1.7
   Compiling regex-syntax v0.8.11
   Compiling futures-core v0.3.34
   Compiling alloc-no-stdlib v3.0.0
   Compiling typeid v1.0.3
   Compiling crossbeam-channel v0.5.17
   Compiling web-time v1.1.0
   Compiling siphasher v1.0.4
   Compiling tracing v0.1.44
   Compiling tinystr v0.8.5
   Compiling potential_utf v0.1.6
   Compiling alloc-stdlib v0.3.0
   Compiling dunce v1.0.5
   Compiling winnow v1.0.5
   Compiling quick-xml v0.42.0
   Compiling windows-collections v0.3.2
   Compiling windows-numerics v0.3.1
   Compiling windows-future v0.3.2
   Compiling icu_locale_core v2.4.0
   Compiling icu_collections v2.4.0
   Compiling brotli-decompressor v6.2.0
   Compiling phf_shared v0.13.1
   Compiling futures-sink v0.3.34
   Compiling option-ext v0.2.0
   Compiling unicode-segmentation v1.13.3
   Compiling toml_writer v1.2.0+spec-1.1.0
   Compiling toml_parser v1.1.5+spec-1.1.0
   Compiling anyhow v1.0.104
   Compiling glob v0.3.4
   Compiling ctor v1.0.13
   Compiling semver v1.0.28
   Compiling phf v0.13.1
   Compiling slab v0.4.12
   Compiling futures-channel v0.3.34
   Compiling mime v0.3.18
   Compiling getrandom v0.3.4
   Compiling heck v0.5.0
   Compiling windows v0.62.2
   Compiling futures-io v0.3.34
   Compiling futures-task v0.3.34
   Compiling simd-adler32 v0.3.10
   Compiling zeroize v1.9.1
   Compiling windows_x86_64_msvc v0.52.6
   Compiling futures-util v0.3.34
   Compiling http-body v1.1.0
   Compiling getrandom v0.2.17
   Compiling untrusted v0.9.0
   Compiling adler2 v2.0.1
   Compiling rustls-pki-types v1.15.1
   Compiling windows-targets v0.52.6
   Compiling brotli v9.1.1
   Compiling try-lock v0.2.5
   Compiling serde v1.0.229
   Compiling icu_provider v2.4.0
   Compiling bitflags v2.13.2
   Compiling deranged v0.5.9
   Compiling serde_json v1.0.154
   Compiling uuid v1.29.0
   Compiling serde_spanned v1.1.2
   Compiling erased-serde v0.4.11
   Compiling toml_datetime v1.1.2+spec-1.1.0
   Compiling serde_with v3.24.0
   Compiling ring v0.17.14
   Compiling icu_properties v2.4.0
   Compiling icu_normalizer v2.4.0
   Compiling regex-automata v0.4.18
   Compiling cfb v0.14.0
   Compiling dpi v0.1.2
   Compiling serde-untagged v0.1.9
   Compiling toml v1.2.0+spec-1.1.0
   Compiling keyboard-types v0.8.3
   Compiling tower-service v0.3.3
   Compiling atomic-waker v1.1.2
   Compiling want v0.3.2
   Compiling miniz_oxide v0.9.1
   Compiling crc32fast v1.5.4
   Compiling httparse v1.10.1
   Compiling rand_core v0.10.1
   Compiling subtle v2.6.1
   Compiling jsonptr v0.7.1
   Compiling infer v0.22.0
   Compiling serialize-to-javascript v0.1.2
   Compiling time v0.3.55
   Compiling flate2 v1.1.10
   Compiling num-traits v0.2.19
   Compiling json-patch v4.2.0
   Compiling windows_x86_64_msvc v0.48.5
   Compiling idna_adapter v1.2.2
   Compiling rustls-webpki v0.103.16
   Compiling crossbeam-epoch v0.9.21
   Compiling idna v1.1.0
   Compiling miniz_oxide v0.8.9
   Compiling fdeflate v0.3.7
   Compiling sync_wrapper v1.0.2
   Compiling windows-registry v0.6.1
   Compiling core_detect v1.0.0
   Compiling psl-types v2.0.11
   Compiling url v2.5.8
   Compiling pxfm v0.1.30
   Compiling rustls v0.23.46
   Compiling simdutf8 v0.1.5
   Compiling ipnet v2.12.2
   Compiling tower-layer v0.3.3
   Compiling publicsuffix v2.3.0
   Compiling crossbeam-deque v0.8.8
   Compiling regex v1.13.1
   Compiling encoding_rs v0.8.44
   Compiling png v0.18.1
   Compiling windows-targets v0.48.5
   Compiling windows_x86_64_msvc v0.53.1
   Compiling socket2 v0.6.5
   Compiling mio v1.2.4
   Compiling winapi-util v0.1.11
   Compiling dirs-sys v0.5.0
   Compiling urlpattern v0.6.0
   Compiling same-file v1.0.6
   Compiling muda v0.20.0
   Compiling softbuffer v0.4.8
   Compiling dirs v7.0.0
   Compiling tokio v1.54.1
   Compiling walkdir v2.5.0
   Compiling window-vibrancy v0.8.1
   Compiling getrandom v0.4.3
   Compiling webpki-roots v1.0.11
   Compiling byteorder-lite v0.1.0
   Compiling ryu v1.0.23
   Compiling bytemuck v1.25.2
   Compiling cpufeatures v0.3.1
   Compiling error-code v3.4.0
   Compiling cookie v0.18.2
   Compiling plist v1.10.3
   Compiling chacha20 v0.10.2
   Compiling serde_urlencoded v0.7.1
   Compiling clipboard-win v5.4.3
   Compiling windows-targets v0.53.5
   Compiling windows-sys v0.48.0
   Compiling rayon-core v1.13.0
   Compiling winapi v0.3.9
   Compiling keyboard-types v0.7.0
   Compiling cookie_store v0.22.1
   Compiling windows-sys v0.59.0
   Compiling windows-core v0.52.0
   Compiling tray-icon v0.25.1
   Compiling http-body-util v0.1.5
   Compiling either v1.19.0
   Compiling tauri-utils v2.10.2
   Compiling moxcms v0.8.1
   Compiling base64 v0.22.1
   Compiling windows v0.52.0
   Compiling ntapi v0.4.3
   Compiling rayon v1.12.0
   Compiling windows-sys v0.60.2
   Compiling rand v0.10.3
   Compiling rfd v0.17.2
   Compiling dirs-sys v0.4.1
   Compiling os_pipe v1.2.3
   Compiling shared_child v1.1.2
   Compiling futures-executor v0.3.34
   Compiling open v5.4.5
   Compiling data-url v0.3.2
   Compiling fastrand v2.5.0
   Compiling futures v0.3.34
   Compiling dirs v5.0.1
   Compiling tempfile v3.27.0
   Compiling global-hotkey v0.8.0
   Compiling tokio-util v0.7.20
   Compiling tokio-rustls v0.26.6
   Compiling tower v0.5.3
   Compiling image v0.25.10
   Compiling tower-http v0.6.11
   Compiling h2 v0.4.20
   Compiling arboard v3.7.0
   Compiling hyper v1.12.0
   Compiling hyper-util v0.1.21
   Compiling hyper-rustls v0.27.10
   Compiling reqwest v0.12.28
   Compiling sysinfo v0.30.13
   Compiling webview2-com-sys v0.39.1
   Compiling tao v0.37.2
   Compiling tauri-winrt-notification v0.8.1
   Compiling notify-rust v4.18.2
   Compiling webview2-com v0.39.1
   Compiling tauri-runtime v2.12.2
   Compiling wry v0.57.1
   Compiling tauri-runtime-wry v2.12.3
   Compiling tauri v2.12.5
   Compiling tauri-plugin-fs v2.7.1
   Compiling tauri-plugin-process v2.4.0
   Compiling tauri-plugin-clipboard-manager v2.5.0
   Compiling tauri-plugin-notification v2.8.0
   Compiling tauri-plugin-shell v2.6.0
   Compiling tauri-plugin-global-shortcut v2.4.1
   Compiling tauri-plugin-http v2.8.3
   Compiling tauri-plugin-dialog v2.8.4
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
warning: unused import: `Disks`
 --> src\system_info.rs:3:15
  |
3 | use sysinfo::{Disks, System};
  |               ^^^^^
  |
  = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:849:9
    |
849 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:967:9
    |
967 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1082:9
     |
1082 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1229:9
     |
1229 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1394:9
     |
1394 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused variable: `cpus`
   --> src\system_info.rs:211:5
    |
211 |     cpus: &[sysinfo::Cpu],
    |     ^^^^ help: if this is intentional, prefix it with an underscore: `_cpus`
    |
    = note: `#[warn(unused_variables)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:888:48
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
888 |         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FL...
    |                                                ^^^^^^ unnecessary `unsafe` block
    |
    = note: `#[warn(unused_unsafe)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:899:22
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
899 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
    |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:906:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
906 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:912:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
912 |                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:918:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
918 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, No...
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:927:26
    |
853 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
927 |                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1001:17
     |
1001 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1018:54
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1018 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1021:17
     |
1021 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1022:17
     |
1022 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1033:22
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1033 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1040:26
     |
 971 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1040 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1116:17
     |
1116 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1135:54
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1135 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1138:17
     |
1138 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1139:17
     |
1139 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1147:22
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1147 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1155:26
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1155 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1157:27
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1157 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1172:58
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1172 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1184:26
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1184 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1190:30
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1190 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1192:31
     |
1086 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1192 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1263:17
     |
1263 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1280:54
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1280 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1283:17
     |
1283 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1284:17
     |
1284 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1297:22
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1297 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1308:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1308 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1309:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1309 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1310:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1310 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1311:27
     |
1233 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1311 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1428:17
     |
1428 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1445:54
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1445 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1448:17
     |
1448 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1449:17
     |
1449 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1460:22
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1460 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1472:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1472 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1473:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1473 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1474:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1474 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1475:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1475 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1476:27
     |
1398 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1476 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

error[E0382]: borrow of moved value: `enumerator`
    --> src\system_info.rs:1599:27
     |
1592 |     let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM...
     |         ---------- move occurs because `enumerator` has type `windows::Win32::System::Wmi::IEnumWbemClassObject`, which does not implement the `Copy` trait
...
1597 |     loop {
     |     ---- inside of this loop
1598 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
1599 |         let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                           ^^^^^^^^^^ value borrowed here after move
...
1621 |             std::mem::drop(enumerator);
     |                            ---------- value moved here, in previous iteration of loop
     |
help: consider moving the expression out of the loop so it is only moved once
     |
1597 ~     let mut value = std::mem::drop(enumerator);
1598 ~     loop {
1599 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
 ...
1621 |             std::mem::drop(object);
1622 ~             value;
     |
help: consider cloning the value if the performance cost is acceptable
     |
1621 |             std::mem::drop(enumerator.clone());
     |                                      ++++++++

warning: unused variable: `free_space`
    --> src\system_info.rs:1616:17
     |
1616 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`

warning: unused variable: `size`
    --> src\system_info.rs:1617:17
     |
1617 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1618:17
     |
1618 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
     |                 ^^ help: if this is intentional, prefix it with an underscore: `_fs`

For more information about this error, try `rustc --explain E0382`.
warning: `auraos` (bin "auraos" test) generated 52 warnings
error: could not compile `auraos` (bin "auraos" test) due to 1 previous error; 52 warnings emitted

C:\Users\weiyao\AuraOS>
