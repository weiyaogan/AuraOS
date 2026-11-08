**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Program Files\Microsoft Visual Studio\18\Community>cd /d C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>git pull --ff-only origin main
From https://github.com/weiyaogan/AuraOS
 * branch            main       -> FETCH_HEAD
Already up to date.

C:\Users\weiyao\AuraOS>git log -1 --oneline
5064cf7 (HEAD -> main, origin/main, origin/HEAD) Update gpt.md

C:\Users\weiyao\AuraOS>cargo check --manifest-path backend\Cargo.toml --target x86_64-pc-windows-msvc --all-targets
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
warning: `auraos` (bin "auraos") generated 52 warnings
error: could not compile `auraos` (bin "auraos") due to 1 previous error; 52 warnings emitted
warning: build failed, waiting for other jobs to finish...
warning: `auraos` (bin "auraos" test) generated 52 warnings (52 duplicates)
error: could not compile `auraos` (bin "auraos" test) due to 1 previous error; 52 warnings emitted

C:\Users\weiyao\AuraOS>cargo test --manifest-path backend\Cargo.toml --target x86_64-pc-windows-msvc -- --test-threads=1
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
