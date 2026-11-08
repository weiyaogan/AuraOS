**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Program Files\Microsoft Visual Studio\18\Community>cd /d C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>git pull origin main
From https://github.com/weiyaogan/AuraOS
 * branch            main       -> FETCH_HEAD
Already up to date.

C:\Users\weiyao\AuraOS>cd backend

C:\Users\weiyao\AuraOS\backend>cargo test --target x86_64-pc-windows-msvc -- --test-threads=1
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
error[E0308]: mismatched types
    --> src\filesystem.rs:1181:48
     |
1181 |         let result = validate_and_resolve_path(rel_doc.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1181 |         let result = validate_and_resolve_path(&rel_doc.to_string_lossy().to_string());
     |                                                +

error[E0308]: mismatched types
    --> src\filesystem.rs:1191:48
     |
1191 |         let result = validate_and_resolve_path(rel_doc_file.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1191 |         let result = validate_and_resolve_path(&rel_doc_file.to_string_lossy().to_string());
     |                                                +

error[E0308]: mismatched types
    --> src\filesystem.rs:1201:48
     |
1201 |         let result = validate_and_resolve_path(rel_ws_file.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1201 |         let result = validate_and_resolve_path(&rel_ws_file.to_string_lossy().to_string());
     |                                                +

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

For more information about this error, try `rustc --explain E0308`.
warning: `auraos` (bin "auraos" test) generated 44 warnings
error: could not compile `auraos` (bin "auraos" test) due to 3 previous errors; 44 warnings emitted

C:\Users\weiyao\AuraOS\backend>cargo test --target x86_64-pc-windows-msvc -- --test-threads=1
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
error[E0308]: mismatched types
    --> src\filesystem.rs:1181:48
     |
1181 |         let result = validate_and_resolve_path(rel_doc.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1181 |         let result = validate_and_resolve_path(&rel_doc.to_string_lossy().to_string());
     |                                                +

error[E0308]: mismatched types
    --> src\filesystem.rs:1191:48
     |
1191 |         let result = validate_and_resolve_path(rel_doc_file.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1191 |         let result = validate_and_resolve_path(&rel_doc_file.to_string_lossy().to_string());
     |                                                +

error[E0308]: mismatched types
    --> src\filesystem.rs:1201:48
     |
1201 |         let result = validate_and_resolve_path(rel_ws_file.to_string_lossy().to_string());
     |                      ------------------------- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `&str`, found `String`
     |                      |
     |                      arguments to this function are incorrect
     |
note: function defined here
    --> src\filesystem.rs:156:4
     |
 156 | fn validate_and_resolve_path(requested: &str) -> Result<(PathBuf, PathBuf), String> {
     |    ^^^^^^^^^^^^^^^^^^^^^^^^^ ---------------
help: consider borrowing here
     |
1201 |         let result = validate_and_resolve_path(&rel_ws_file.to_string_lossy().to_string());
     |                                                +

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

For more information about this error, try `rustc --explain E0308`.
warning: `auraos` (bin "auraos" test) generated 44 warnings
error: could not compile `auraos` (bin "auraos" test) due to 3 previous errors; 44 warnings emitted

C:\Users\weiyao\AuraOS\backend>
