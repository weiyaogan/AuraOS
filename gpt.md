**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Program Files\Microsoft Visual Studio\18\Community>cd C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>git pull origin main
remote: Enumerating objects: 20, done.
remote: Counting objects: 100% (17/17), done.
remote: Compressing objects: 100% (5/5), done.
remote: Total 10 (delta 7), reused 7 (delta 5), pack-reused 0 (from 0)
Unpacking objects: 100% (10/10), 1.73 KiB | 61.00 KiB/s, done.
From https://github.com/weiyaogan/AuraOS
 * branch            main       -> FETCH_HEAD
   5064cf7..f1c7138  main       -> origin/main
Updating 5064cf7..f1c7138
Fast-forward
 backend/src/system_info.rs |  15 --
 gpt.md                     | 593 +--------------------------------------------
 2 files changed, 5 insertions(+), 603 deletions(-)

C:\Users\weiyao\AuraOS>git log -1 --oneline
f1c7138 (HEAD -> main, origin/main, origin/HEAD) Merge remote-tracking branch 'origin/main'

C:\Users\weiyao\AuraOS>cd backend

C:\Users\weiyao\AuraOS\backend>cargo check --all-targets
    Checking auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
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
   --> src\system_info.rs:965:9
    |
965 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1078:9
     |
1078 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1223:9
     |
1223 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1386:9
     |
1386 |     use windows::Win32::System::Ole::*;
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
    --> src\system_info.rs:1112:17
     |
1112 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1131:54
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1131 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1134:17
     |
1134 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1135:17
     |
1135 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1143:22
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1143 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1151:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1151 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1153:27
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1153 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1167:58
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1167 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1179:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1179 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1185:30
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1185 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1187:31
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1187 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1257:17
     |
1257 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1274:54
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1274 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1277:17
     |
1277 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1278:17
     |
1278 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1291:22
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1291 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1302:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1302 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1303:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1303 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1304:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1304 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1305:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1305 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1420:17
     |
1420 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1437:54
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1437 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1440:17
     |
1440 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1441:17
     |
1441 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1452:22
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1452 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1464:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1464 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1465:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1465 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1466:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1466 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1467:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1467 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1468:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1468 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unused variable: `free_space`
    --> src\system_info.rs:1604:17
     |
1604 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`

warning: unused variable: `size`
    --> src\system_info.rs:1605:17
     |
1605 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1606:17
     |
1606 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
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
  --> src\system_info.rs:73:5
   |
68 | pub enum DiskType {
   |          -------- variants in this enum
...
73 |     Nvme,
   |     ^^^^
74 |     Removable,
75 |     Optical,
   |     ^^^^^^^
76 |     Virtual,
   |     ^^^^^^^
   |
   = note: `DiskType` has derived impls for the traits `Clone` and `Debug`, but these are intentionally ignored during dead code analysis

warning: function `read_cpu_frequency_linux` is never used
   --> src\system_info.rs:282:4
    |
282 | fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^^^^^^^^^^^

warning: function `capitalize_first` is never used
   --> src\system_info.rs:526:4
    |
526 | fn capitalize_first(s: &str) -> String {
    |    ^^^^^^^^^^^^^^^^

warning: function `parse_size_to_bytes` is never used
   --> src\system_info.rs:641:4
    |
641 | fn parse_size_to_bytes(size_str: &str) -> u64 {
    |    ^^^^^^^^^^^^^^^^^^^

warning: function `determine_disk_type` is never used
   --> src\system_info.rs:678:4
    |
678 | fn determine_disk_type(name: &str, transport: &Option<String>, rota: Option<u8>, model: &Option<String>) -> Di...
    |    ^^^^^^^^^^^^^^^^^^^

warning: function `get_disk_usage` is never used
   --> src\system_info.rs:731:4
    |
731 | fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^

warning: `auraos` (bin "auraos") generated 65 warnings (run `cargo fix --bin "auraos" -p auraos` to apply 5 suggestions)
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

warning: `auraos` (bin "auraos" test) generated 58 warnings (55 duplicates)
    Finished `dev` profile [unoptimized + debuginfo] target(s) in 2.29s

C:\Users\weiyao\AuraOS\backend>cargo test -- --test-threads=1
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
   --> src\system_info.rs:965:9
    |
965 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1078:9
     |
1078 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1223:9
     |
1223 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1386:9
     |
1386 |     use windows::Win32::System::Ole::*;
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
    --> src\system_info.rs:1112:17
     |
1112 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1131:54
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1131 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1134:17
     |
1134 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1135:17
     |
1135 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1143:22
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1143 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1151:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1151 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1153:27
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1153 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1167:58
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1167 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1179:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1179 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1185:30
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1185 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1187:31
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1187 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1257:17
     |
1257 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1274:54
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1274 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1277:17
     |
1277 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1278:17
     |
1278 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1291:22
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1291 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1302:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1302 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1303:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1303 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1304:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1304 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1305:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1305 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1420:17
     |
1420 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1437:54
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1437 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1440:17
     |
1440 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1441:17
     |
1441 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1452:22
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1452 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1464:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1464 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1465:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1465 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1466:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1466 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1467:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1467 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1468:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1468 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unused variable: `free_space`
    --> src\system_info.rs:1604:17
     |
1604 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`

warning: unused variable: `size`
    --> src\system_info.rs:1605:17
     |
1605 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1606:17
     |
1606 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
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
   --> src\system_info.rs:282:4
    |
282 | fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^^^^^^^^^^^

warning: function `capitalize_first` is never used
   --> src\system_info.rs:526:4
    |
526 | fn capitalize_first(s: &str) -> String {
    |    ^^^^^^^^^^^^^^^^

warning: function `get_disk_usage` is never used
   --> src\system_info.rs:731:4
    |
731 | fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^

warning: `auraos` (bin "auraos" test) generated 58 warnings (run `cargo fix --bin "auraos" -p auraos --tests` to apply 5 suggestions)
    Finished `test` profile [unoptimized + debuginfo] target(s) in 5.08s
     Running unittests src\main.rs (target\debug\deps\auraos-299030ef29994699.exe)

running 84 tests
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
test filesystem::tests::test_fs_exists_false ... FAILED
test filesystem::tests::test_fs_exists_true ... FAILED
test filesystem::tests::test_fs_folder_size_accepts_absolute_path ... ok
test filesystem::tests::test_fs_read_dir_errors_collected ... FAILED
test filesystem::tests::test_fs_read_dir_nonexistent ... ok
test filesystem::tests::test_fs_read_dir_pagination ... FAILED
test filesystem::tests::test_fs_read_dir_traversal ... ok
test filesystem::tests::test_fs_stat_directory ... FAILED
test filesystem::tests::test_fs_stat_empty_file ... FAILED
test filesystem::tests::test_fs_stat_file ... FAILED
test filesystem::tests::test_fs_stat_large_file ... FAILED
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
test filesystem::tests::test_validate_and_resolve_path_absolute_rejected ... FAILED
test filesystem::tests::test_validate_and_resolve_path_blocked_dir ... ok
test filesystem::tests::test_validate_and_resolve_path_home ... ok
test filesystem::tests::test_validate_and_resolve_path_traversal_rejected ... ok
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

---- filesystem::tests::test_fs_exists_false stdout ----

thread 'filesystem::tests::test_fs_exists_false' (24848) panicked at src\filesystem.rs:1170:9:
fs_exists should return Ok for nonexistent path, got: Err("Access denied: parent path resolves outside home directory")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace

---- filesystem::tests::test_fs_exists_true stdout ----

thread 'filesystem::tests::test_fs_exists_true' (8380) panicked at src\filesystem.rs:1163:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_read_dir_errors_collected stdout ----

thread 'filesystem::tests::test_fs_read_dir_errors_collected' (4616) panicked at src\filesystem.rs:1239:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_read_dir_pagination stdout ----

thread 'filesystem::tests::test_fs_read_dir_pagination' (13424) panicked at src\filesystem.rs:1217:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_directory stdout ----

thread 'filesystem::tests::test_fs_stat_directory' (14544) panicked at src\filesystem.rs:1141:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_empty_file stdout ----

thread 'filesystem::tests::test_fs_stat_empty_file' (38464) panicked at src\filesystem.rs:1269:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_file stdout ----

thread 'filesystem::tests::test_fs_stat_file' (36820) panicked at src\filesystem.rs:1118:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_large_file stdout ----

thread 'filesystem::tests::test_fs_stat_large_file' (39652) panicked at src\filesystem.rs:1294:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_validate_and_resolve_path_absolute_rejected stdout ----

thread 'filesystem::tests::test_validate_and_resolve_path_absolute_rejected' (55600) panicked at src\filesystem.rs:1067:9:
assertion failed: result.unwrap_err().contains("Absolute paths are not allowed")


failures:
    filesystem::tests::test_fs_exists_false
    filesystem::tests::test_fs_exists_true
    filesystem::tests::test_fs_read_dir_errors_collected
    filesystem::tests::test_fs_read_dir_pagination
    filesystem::tests::test_fs_stat_directory
    filesystem::tests::test_fs_stat_empty_file
    filesystem::tests::test_fs_stat_file
    filesystem::tests::test_fs_stat_large_file
    filesystem::tests::test_validate_and_resolve_path_absolute_rejected

test result: FAILED. 75 passed; 9 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.45s

error: test failed, to rerun pass `--bin auraos`

C:\Users\weiyao\AuraOS\backend>cargo test -- --test-threads=1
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
   --> src\system_info.rs:965:9
    |
965 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1078:9
     |
1078 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1223:9
     |
1223 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1386:9
     |
1386 |     use windows::Win32::System::Ole::*;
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
    --> src\system_info.rs:1112:17
     |
1112 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1131:54
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1131 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::f...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1134:17
     |
1134 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1135:17
     |
1135 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1143:22
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1143 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1151:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1151 |                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, N...
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1153:27
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1153 |                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, N...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1167:58
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1167 |             let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &BST...
     |                                                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1179:26
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1179 |                 let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                          ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1185:30
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1185 |                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_va...
     |                              ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1187:31
     |
1082 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1187 |                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_va...
     |                               ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1257:17
     |
1257 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1274:54
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1274 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1277:17
     |
1277 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1278:17
     |
1278 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1291:22
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1291 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1302:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1302 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1303:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1303 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1304:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1304 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1305:27
     |
1227 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1305 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1420:17
     |
1420 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1437:54
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1437 |         let enumerator: IEnumWbemClassObject = match unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, ...
     |                                                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1440:17
     |
1440 |                 unsafe { std::mem::drop(services) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1441:17
     |
1441 |                 unsafe { std::mem::drop(locator) };
     |                 ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1452:22
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1452 |             let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                      ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1464:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1464 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1465:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1465 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1466:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1466 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1467:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1467 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unnecessary `unsafe` block
    --> src\system_info.rs:1468:27
     |
1390 |     unsafe {
     |     ------ because it's nested under this `unsafe` block
...
1468 |                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None...
     |                           ^^^^^^ unnecessary `unsafe` block

warning: unused variable: `free_space`
    --> src\system_info.rs:1604:17
     |
1604 |             let free_space = if hr2.is_ok() { variant_to_u64(&free_space_var) } else { 0 };
     |                 ^^^^^^^^^^ help: if this is intentional, prefix it with an underscore: `_free_space`

warning: unused variable: `size`
    --> src\system_info.rs:1605:17
     |
1605 |             let size = if hr3.is_ok() { variant_to_u64(&size_var) } else { 0 };
     |                 ^^^^ help: if this is intentional, prefix it with an underscore: `_size`

warning: unused variable: `fs`
    --> src\system_info.rs:1606:17
     |
1606 |             let fs = if hr4.is_ok() { Some(variant_to_string(&fs_var)) } else { None };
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
   --> src\system_info.rs:282:4
    |
282 | fn read_cpu_frequency_linux() -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^^^^^^^^^^^

warning: function `capitalize_first` is never used
   --> src\system_info.rs:526:4
    |
526 | fn capitalize_first(s: &str) -> String {
    |    ^^^^^^^^^^^^^^^^

warning: function `get_disk_usage` is never used
   --> src\system_info.rs:731:4
    |
731 | fn get_disk_usage(mount_point: &str) -> (Option<u64>, Option<u64>) {
    |    ^^^^^^^^^^^^^^

warning: `auraos` (bin "auraos" test) generated 58 warnings (run `cargo fix --bin "auraos" -p auraos --tests` to apply 5 suggestions)
    Finished `test` profile [unoptimized + debuginfo] target(s) in 0.48s
     Running unittests src\main.rs (target\debug\deps\auraos-299030ef29994699.exe)

running 84 tests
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
test filesystem::tests::test_fs_exists_false ... FAILED
test filesystem::tests::test_fs_exists_true ... FAILED
test filesystem::tests::test_fs_folder_size_accepts_absolute_path ... ok
test filesystem::tests::test_fs_read_dir_errors_collected ... FAILED
test filesystem::tests::test_fs_read_dir_nonexistent ... ok
test filesystem::tests::test_fs_read_dir_pagination ... FAILED
test filesystem::tests::test_fs_read_dir_traversal ... ok
test filesystem::tests::test_fs_stat_directory ... FAILED
test filesystem::tests::test_fs_stat_empty_file ... FAILED
test filesystem::tests::test_fs_stat_file ... FAILED
test filesystem::tests::test_fs_stat_large_file ... FAILED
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
test filesystem::tests::test_validate_and_resolve_path_absolute_rejected ... FAILED
test filesystem::tests::test_validate_and_resolve_path_blocked_dir ... ok
test filesystem::tests::test_validate_and_resolve_path_home ... ok
test filesystem::tests::test_validate_and_resolve_path_traversal_rejected ... ok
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

---- filesystem::tests::test_fs_exists_false stdout ----

thread 'filesystem::tests::test_fs_exists_false' (40300) panicked at src\filesystem.rs:1170:9:
fs_exists should return Ok for nonexistent path, got: Err("Access denied: parent path resolves outside home directory")
note: run with `RUST_BACKTRACE=1` environment variable to display a backtrace

---- filesystem::tests::test_fs_exists_true stdout ----

thread 'filesystem::tests::test_fs_exists_true' (28680) panicked at src\filesystem.rs:1163:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_read_dir_errors_collected stdout ----

thread 'filesystem::tests::test_fs_read_dir_errors_collected' (51940) panicked at src\filesystem.rs:1239:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_read_dir_pagination stdout ----

thread 'filesystem::tests::test_fs_read_dir_pagination' (6304) panicked at src\filesystem.rs:1217:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_directory stdout ----

thread 'filesystem::tests::test_fs_stat_directory' (43972) panicked at src\filesystem.rs:1141:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_empty_file stdout ----

thread 'filesystem::tests::test_fs_stat_empty_file' (37484) panicked at src\filesystem.rs:1269:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_file stdout ----

thread 'filesystem::tests::test_fs_stat_file' (52628) panicked at src\filesystem.rs:1118:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_fs_stat_large_file stdout ----

thread 'filesystem::tests::test_fs_stat_large_file' (6800) panicked at src\filesystem.rs:1294:9:
assertion failed: result.is_ok()

---- filesystem::tests::test_validate_and_resolve_path_absolute_rejected stdout ----

thread 'filesystem::tests::test_validate_and_resolve_path_absolute_rejected' (15288) panicked at src\filesystem.rs:1067:9:
assertion failed: result.unwrap_err().contains("Absolute paths are not allowed")


failures:
    filesystem::tests::test_fs_exists_false
    filesystem::tests::test_fs_exists_true
    filesystem::tests::test_fs_read_dir_errors_collected
    filesystem::tests::test_fs_read_dir_pagination
    filesystem::tests::test_fs_stat_directory
    filesystem::tests::test_fs_stat_empty_file
    filesystem::tests::test_fs_stat_file
    filesystem::tests::test_fs_stat_large_file
    filesystem::tests::test_validate_and_resolve_path_absolute_rejected

test result: FAILED. 75 passed; 9 failed; 0 ignored; 0 measured; 0 filtered out; finished in 0.40s

error: test failed, to rerun pass `--bin auraos`

C:\Users\weiyao\AuraOS\backend>
