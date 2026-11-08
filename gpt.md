**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Program Files\Microsoft Visual Studio\18\Community>cd C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>git pull origin main
remote: Enumerating objects: 15, done.
remote: Counting objects: 100% (15/15), done.
remote: Compressing objects: 100% (5/5), done.
remote: Total 10 (delta 7), reused 7 (delta 5), pack-reused 0 (from 0)
Unpacking objects: 100% (10/10), 2.01 KiB | 66.00 KiB/s, done.
From https://github.com/weiyaogan/AuraOS
 * branch            main       -> FETCH_HEAD
   b65f7b0..ed23d7e  main       -> origin/main
Updating b65f7b0..ed23d7e
Fast-forward
 backend/src/filesystem.rs |  6 ++----
 gpt.md                    | 40 +++++++++++++++++++++-------------------
 2 files changed, 23 insertions(+), 23 deletions(-)

C:\Users\weiyao\AuraOS>cd backend

C:\Users\weiyao\AuraOS\backend>
C:\Users\weiyao\AuraOS\backend>cargo check --target x86_64-pc-windows-msvc --all-targets
    Checking auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
warning: unnecessary `unsafe` block
   --> src\system_info.rs:900:22
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
900 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
    |                      ^^^^^^ unnecessary `unsafe` block
    |
    = note: `#[warn(unused_unsafe)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:907:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
907 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:913:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
913 |                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:919:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
919 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, No...
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:928:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
928 |                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:999:17
    |
999 |                 unsafe { std::mem::drop(locator) };
    |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1016:54
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1016 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1019:17
     |
1019 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1020:17
     |
1020 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1031:22
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1031 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1038:26
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1038 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1111:17
     |
1111 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1130:54
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1130 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1133:17
     |
1133 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1134:17
     |
1134 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1142:22
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1142 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1150:26
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1150 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1152:27
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1152 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1166:58
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1166 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1178:26
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1178 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1184:30
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1184 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1186:31
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1186 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1255:17
     |
1255 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1272:54
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1272 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1275:17
     |
1275 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1276:17
     |
1276 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1289:22
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1289 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1300:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1300 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1301:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1301 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1302:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1302 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1303:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1303 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1417:17
     |
1417 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1434:54
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1434 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1437:17
     |
1437 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1438:17
     |
1438 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1449:22
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1449 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1461:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1461 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1462:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1462 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1463:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1463 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1464:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1464 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1465:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1465 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unused variable: `free_space`
    --> src\system_info.rs:1601:17
     |
1601 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`
     |
     = note: `#[warn(unused_variables)]` (part of `#[warn(unused)]`) on by default

warning: unused variable: `size`
    --> src\system_info.rs:1602:17
     |
1602 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1603:17
     |
1603 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
     |                 ^^ help: if this is intentional, prefix it with an underscore: `_fs`

warning: struct `DesktopEntryFields` is never constructed
   --> src\applications.rs:924:8
    |
924 | struct DesktopEntryFields {
    |        ^^^^^^^^^^^^^^^^^^
    |
    = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default

warning: function `parse_desktop_entry` is never used
   --> src\applications.rs:934:4
    |
934 | fn parse_desktop_entry(content: &str) -> Option<DesktopEntryFields> {
    |    ^^^^^^^^^^^^^^^^^^^

warning: function `parse_boolean` is never used
   --> src\applications.rs:978:4
    |
978 | fn parse_boolean(value: &str) -> bool {
    |    ^^^^^^^^^^^^^

warning: function `parse_exec` is never used
   --> src\applications.rs:982:4
    |
982 | fn parse_exec(exec: &str) -> Option<(String, Vec<String>)> {
    |    ^^^^^^^^^^

warning: function `tokenize_exec` is never used
   --> src\applications.rs:995:4
    |
995 | fn tokenize_exec(exec: &str) -> Option<Vec<String>> {
    |    ^^^^^^^^^^^^^

warning: function `strip_field_codes` is never used
    --> src\applications.rs:1047:4
     |
1047 | fn strip_field_codes(token: &str) -> String {
     |    ^^^^^^^^^^^^^^^^^

warning: function `is_exec_field_code` is never used
    --> src\applications.rs:1072:4
     |
1072 | fn is_exec_field_code(code: char) -> bool {
     |    ^^^^^^^^^^^^^^^^^^

warning: variants `Nvme`, `Optical`, and `Virtual` are never constructed
  --> src\system_info.rs:75:5
   |
70 | pub enum DiskType {
   |          -------- variants in this enum
...
75 |     Nvme,
   |     ^^^^
76 |     Removable,
77 |     Optical,
   |     ^^^^^^^
78 |     Virtual,
   |     ^^^^^^^
   |
   = note: `DiskType` has derived impls for the traits `Clone` and `Debug`, but these are intentionally ignored during dead code analysis

warning: function `read_cpu_frequency_linux` is never used
   --> src\system_info.rs:284:4
    |
284 | fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^^^^^^^^^^^

warning: function `capitalize_first` is never used
   --> src\system_info.rs:528:4
    |
528 | fn capitalize_first(s: &str) -> String {
    |    ^^^^^^^^^^^^^^^^

warning: function `parse_size_to_bytes` is never used
   --> src\system_info.rs:643:4
    |
643 | fn parse_size_to_bytes(size_str: &str) -> u64 {
    |    ^^^^^^^^^^^^^^^^^^^

warning: function `determine_disk_type` is never used
   --> src\system_info.rs:680:4
    |
680 | fn determine_disk_type(name: &str, transport: &Option<String>, rota: Option<u8>, model: &Option<String>) -> Di...
    |    ^^^^^^^^^^^^^^^^^^^

warning: function `get_disk_usage` is never used
   --> src\system_info.rs:733:4
    |
733 | fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^

warning: `auraos` (bin "auraos") generated 57 warnings (run `cargo fix --bin "auraos" -p auraos` to apply 3 suggestions)
warning: static `TEMP_COUNTER` is never used
    --> src\applications.rs:1351:12
     |
1351 |     static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);
     |            ^^^^^^^^^^^^
     |
     = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default

warning: struct `TempDirectory` is never constructed
    --> src\applications.rs:1353:12
     |
1353 |     struct TempDirectory {
     |            ^^^^^^^^^^^^^

warning: associated items `new` and `write` are never used
    --> src\applications.rs:1358:12
     |
1357 |     impl TempDirectory {
     |     ------------------ associated items in this implementation
1358 |         fn new() -> Self {
     |            ^^^
...
1368 |         fn write(&self, relative: &str, contents: &str) -> PathBuf {
     |            ^^^^^

warning: `auraos` (bin "auraos" test) generated 50 warnings (47 duplicates)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2.24s

C:\Users\weiyao\AuraOS\backend>cargo test --target x86_64-pc-windows-msvc -- --test-threads=1
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
warning: unnecessary `unsafe` block
   --> src\system_info.rs:900:22
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
900 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
    |                      ^^^^^^ unnecessary `unsafe` block
    |
    = note: `#[warn(unused_unsafe)]` (part of `#[warn(unused)]`) on by default

warning: unnecessary `unsafe` block
   --> src\system_info.rs:907:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
907 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:913:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
913 |                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:919:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
919 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, No...
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:928:26
    |
854 |     unsafe {
    |     ------ because it's nested under this `unsafe` block
...
928 |                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
   --> src\system_info.rs:999:17
    |
999 |                 unsafe { std::mem::drop(locator) };
    |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1016:54
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1016 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1019:17
     |
1019 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1020:17
     |
1020 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1031:22
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1031 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1038:26
     |
 969 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1038 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1111:17
     |
1111 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1130:54
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1130 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1133:17
     |
1133 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1134:17
     |
1134 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1142:22
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1142 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1150:26
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1150 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1152:27
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1152 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1166:58
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1166 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1178:26
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1178 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1184:30
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1184 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1186:31
     |
1081 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1186 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1255:17
     |
1255 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1272:54
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1272 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1275:17
     |
1275 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1276:17
     |
1276 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1289:22
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1289 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1300:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1300 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1301:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1301 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1302:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1302 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1303:27
     |
1225 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1303 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1417:17
     |
1417 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1434:54
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1434 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1437:17
     |
1437 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1438:17
     |
1438 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1449:22
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1449 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1461:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1461 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1462:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1462 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1463:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1463 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1464:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1464 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1465:27
     |
1387 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1465 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unused variable: `free_space`
    --> src\system_info.rs:1601:17
     |
1601 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`
     |
     = note: `#[warn(unused_variables)]` (part of `#[warn(unused)]`) on by default

warning: unused variable: `size`
    --> src\system_info.rs:1602:17
     |
1602 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1603:17
     |
1603 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
     |                 ^^ help: if this is intentional, prefix it with an underscore: `_fs`

warning: static `TEMP_COUNTER` is never used
    --> src\applications.rs:1351:12
     |
1351 |     static TEMP_COUNTER: AtomicU64 = AtomicU64::new(0);
     |            ^^^^^^^^^^^^
     |
     = note: `#[warn(dead_code)]` (part of `#[warn(unused)]`) on by default

warning: struct `TempDirectory` is never constructed
    --> src\applications.rs:1353:12
     |
1353 |     struct TempDirectory {
     |            ^^^^^^^^^^^^^

warning: associated items `new` and `write` are never used
    --> src\applications.rs:1358:12
     |
1357 |     impl TempDirectory {
     |     ------------------ associated items in this implementation
1358 |         fn new() -> Self {
     |            ^^^
...
1368 |         fn write(&self, relative: &str, contents: &str) -> PathBuf {
     |            ^^^^^

warning: function `read_cpu_frequency_linux` is never used
   --> src\system_info.rs:284:4
    |
284 | fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^^^^^^^^^^^

warning: function `capitalize_first` is never used
   --> src\system_info.rs:528:4
    |
528 | fn capitalize_first(s: &str) -> String {
    |    ^^^^^^^^^^^^^^^^

warning: function `get_disk_usage` is never used
   --> src\system_info.rs:733:4
    |
733 | fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^

warning: `auraos` (bin "auraos" test) generated 50 warnings (run `cargo fix --bin "auraos" -p auraos --tests` to apply 3 suggestions)
    Finished `test` profile [unoptimized + debuginfo] target(s) in 4.36s
     Running unittests src\main.rs (target\x86_64-pc-windows-msvc\debug\deps\auraos-d4ddd4a4a301dd14.exe)

running 87 tests
test applications::tests::builtin_calculator_is_only_added_when_missing ... ok
test applications::tests::clean_query_trims_punctuation_and_collapses_whitespace ... ok
test applications::tests::equal_matches_are_returned_as_choices ... ok
test applications::tests::exact_match_on_multi_word_application_name_still_auto_launches ... ok
test applications::tests::exact_matches_stay_auto_launchable_without_confirmation ... ok
test applications::tests::find_responses_serialize_with_the_expected_status_tags ... ok
test applications::tests::fuzzy_matching_corrects_application_name_typos ... ok
test applications::tests::fuzzy_matching_handles_escaped_typo_in_multi_word_names ... ok
test applications::tests::fuzzy_matching_handles_multi_word_application_names ... ok
test applications::tests::fuzzy_single_match_requests_user_confirmation ... ok
test applications::tests::identical_names_are_ambiguous ... ok
test applications::tests::matching_is_case_insensitive_and_supports_partial_names ... ok
test applications::tests::matching_prefers_exact_matches_over_partial_matches ... ok
test applications::tests::multiple_equal_best_matches_still_request_confirmation ... ok
test applications::tests::multiple_similarly_named_applications_request_confirmation ... ok
test applications::tests::no_match_returns_low_confidence_and_suggests_closest_applications ... ok
test applications::tests::parses_desktop_entry_and_ignores_other_sections ... ok
test applications::tests::parses_exec_quotes_escapes_and_field_codes ... ok
test applications::tests::rejects_invalid_exec_lines ... ok
test applications::tests::responses_serialize_with_the_expected_status_tags ... ok
test applications::tests::shell_metacharacters_remain_plain_arguments ... ok
test applications::tests::unrelated_names_do_not_get_incorrect_suggestions ... ok
test applications::tests::warm_up_is_non_blocking_and_discovery_timeout_recovers ... ok
test calculator::tests::missing_calculators_return_a_clear_error ... ok
test filesystem::tests::test_blocked_dir_in_path ... ok
test filesystem::tests::test_calculate_folder_size_depth_limit ... ok
test filesystem::tests::test_calculate_folder_size_empty_folder ... ok
test filesystem::tests::test_calculate_folder_size_inaccessible_entry ... ok
test filesystem::tests::test_calculate_folder_size_nested_folders ... ok
test filesystem::tests::test_delete_outside_workspace_rejected ... ok
test filesystem::tests::test_delete_path_traversal_rejected ... ok
test filesystem::tests::test_delete_sibling_prefix_directory_rejected ... ok
test filesystem::tests::test_delete_workspace_directory_recursively ... ok
test filesystem::tests::test_delete_workspace_file ... ok
test filesystem::tests::test_delete_workspace_item_command_absolute_and_relative ... ok
test filesystem::tests::test_delete_workspace_item_command_rejects_outside_path ... ok
test filesystem::tests::test_delete_workspace_root_alias_rejected ... ok
test filesystem::tests::test_delete_workspace_root_rejected ... ok
test filesystem::tests::test_fs_exists_false ... ok
test filesystem::tests::test_fs_exists_true ... ok
test filesystem::tests::test_fs_folder_size_accepts_absolute_path ... ok
test filesystem::tests::test_fs_read_dir_errors_collected ... ok
test filesystem::tests::test_fs_read_dir_nonexistent ... ok
test filesystem::tests::test_fs_read_dir_pagination ... ok
test filesystem::tests::test_fs_read_dir_traversal ... ok
test filesystem::tests::test_fs_stat_directory ... ok
test filesystem::tests::test_fs_stat_empty_file ... ok
test filesystem::tests::test_fs_stat_file ... ok
test filesystem::tests::test_fs_stat_large_file ... ok
test filesystem::tests::test_import_accepts_absolute_path_inside_home ... ok
test filesystem::tests::test_import_accepts_home_relative_path ... ok
test filesystem::tests::test_import_duplicate_folder_names_do_not_overwrite ... ok
test filesystem::tests::test_import_duplicate_names_do_not_overwrite ... ok
test filesystem::tests::test_import_metadata_comes_from_destination ... ok
test filesystem::tests::test_import_partial_batch_keeps_successes_and_reports_failures ... ok
test filesystem::tests::test_import_preserves_original_files ... ok
test filesystem::tests::test_import_rejects_absolute_path_outside_home ... ok
test filesystem::tests::test_import_rejects_blocked_directory ... ok
test filesystem::tests::test_import_rejects_workspace_ancestor ... ok
test filesystem::tests::test_import_to_workspace_duplicate_names ... ok
test filesystem::tests::test_import_to_workspace_folder ... ok
test filesystem::tests::test_import_to_workspace_multiple_files ... ok
test filesystem::tests::test_import_to_workspace_single_file ... ok
test filesystem::tests::test_resolve_path_within_home_accepts_absolute_inside_home ... ok
test filesystem::tests::test_unique_workspace_destination_appends_counter ... ok
test filesystem::tests::test_validate_and_resolve_path_absolute_rejected ... ok
test filesystem::tests::test_validate_and_resolve_path_blocked_dir ... ok
test filesystem::tests::test_validate_and_resolve_path_home ... ok
test filesystem::tests::test_validate_and_resolve_path_traversal_rejected ... ok
test filesystem::tests::test_validate_and_resolve_path_windows_drive_absolute_rejected ... FAILED
test filesystem::tests::test_validate_and_resolve_path_windows_relative_accepted ... FAILED
test filesystem::tests::test_validate_path_for_exists_windows_drive_absolute_rejected ... ok
test system_info::tests::determine_disk_type_nvme ... ok
test system_info::tests::determine_disk_type_optical ... ok
test system_info::tests::determine_disk_type_rotational_hdd ... ok
test system_info::tests::determine_disk_type_rotational_ssd ... ok
test system_info::tests::determine_disk_type_usb ... ok
test system_info::tests::normalize_cpu_vendor_amd ... ok
test system_info::tests::normalize_cpu_vendor_intel ... ok
test system_info::tests::normalize_cpu_vendor_unknown ... ok
test system_info::tests::parse_size_to_bytes_gb ... ok
test system_info::tests::parse_size_to_bytes_kb ... ok
test system_info::tests::parse_size_to_bytes_mb ... ok
test system_info::tests::usage_percent_calculates_memory_pressure ... ok
test system_info::tests::usage_percent_handles_zero_total_memory ... ok
test system_info::tests::windows_tests::sku_to_edition_windows_10_home ... ok
test system_info::tests::windows_tests::sku_to_edition_windows_11_pro ... ok

failures:

---- filesystem::tests::test_validate_and_resolve_path_windows_drive_absolute_rejected stdout ----

thread 'filesystem::tests::test_validate_and_resolve_path_windows_drive_absolute_rejected' (46692) panicked at src\filesystem.rs:1131:9:
Valid relative path should be accepted, got: Some("Path does not exist or cannot be accessed: The system cannot find the file specified. (os error 2)")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace

---- filesystem::tests::test_validate_and_resolve_path_windows_relative_accepted stdout ----

thread 'filesystem::tests::test_validate_and_resolve_path_windows_relative_accepted' (41360) panicked at src\filesystem.rs:1166:9:
assertion failed: result.is_ok()


failures:
    filesystem::tests::test_validate_and_resolve_path_windows_drive_absolute_rejected
    filesystem::tests::test_validate_and_resolve_path_windows_relative_accepted

test result: FAILED. 85 passed; 2 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.42s

error: test failed, to rerun pass `--bin auraos`

C:\Users\weiyao\AuraOS\backend>
