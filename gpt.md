Windows PowerShell 5.1
Copyright (C) Microsoft Corporation. All rights reserved.

PS C:\Users\weiyao> cd AuraOS
PS C:\Users\weiyao\AuraOS> cd frontend
PS C:\Users\weiyao\AuraOS\frontend> npm.cmd run tauri dev

> auraos@0.1.0 tauri
> node scripts/tauri.mjs dev

     Running BeforeDevCommand (`npm run dev`)

> auraos@0.1.0 dev
> vite


  VITE v5.4.21  ready in 327 ms

  ➜  Local:   http://localhost:1420/
  ➜  Network: use --host to expose
     Running DevCommand (`cargo  run --no-default-features --color always --`)
        Info Watching C:\Users\weiyao\AuraOS\backend for changes...
   Compiling chrono v0.4.45
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
   --> src\system_info.rs:844:14
    |
844 |         ) == ERROR_SUCCESS
    |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
   --> src\system_info.rs:862:26
    |
862 |             if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
    |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_WINNT` in this scope
     --> src\system_info.rs:1105:13
      |
 1105 |             RPC_C_AUTHN_WINNT,
      |             ^^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1105 -             RPC_C_AUTHN_WINNT,
 1105 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `RPC_C_AUTHZ_NONE` in this scope
     --> src\system_info.rs:1106:13
      |
 1106 |             RPC_C_AUTHZ_NONE,
      |             ^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1106 -             RPC_C_AUTHZ_NONE,
 1106 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `COINIT_MULTITHREADED` in this scope
    --> src\system_info.rs:1187:34
     |
1187 |             CoInitializeEx(None, COINIT_MULTITHREADED)?;
     |                                  ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_LEVEL_DEFAULT` in this scope
    --> src\system_info.rs:1193:17
     |
1193 |                 RPC_C_AUTHN_LEVEL_DEFAULT,
     |                 ^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_IMP_LEVEL_IMPERSONATE` in this scope
    --> src\system_info.rs:1194:17
     |
1194 |                 RPC_C_IMP_LEVEL_IMPERSONATE,
     |                 ^^^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `EOAC_NONE` in this scope
    --> src\system_info.rs:1196:17
     |
1196 |                 EOAC_NONE,
     |                 ^^^^^^^^^
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\Graphics\Gdi\mod.rs:2442:1
     |
2442 | pub const CC_NONE: u32 = 0u32;
     | ---------------------- similarly named constant `CC_NONE` defined here
     |
help: a constant with a similar name exists
     |
1196 -                 EOAC_NONE,
1196 +                 CC_NONE,
     |

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1212:32
     |
1212 | fn variant_to_string(variant: &VARIANT) -> windows::core::Result<String> {
     |                                ^^^^^^^ not found in this scope

error[E0425]: cannot find value `VT_BSTR` in this scope
    --> src\system_info.rs:1214:56
     |
1214 |         if variant.Anonymous.Anonymous.Anonymous.vt == VT_BSTR.0 as u16 {
     |                                                        ^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1301:14
     |
1301 |         ) == ERROR_SUCCESS
     |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1322:26
     |
1322 |             if result == ERROR_SUCCESS && value_type == REG_SZ && value_size > 0 {
     |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1350:14
     |
1350 |         ) == ERROR_SUCCESS
     |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1371:26
     |
1371 |             if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
     |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_WINNT` in this scope
     --> src\system_info.rs:1419:13
      |
 1419 |             RPC_C_AUTHN_WINNT,
      |             ^^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1419 -             RPC_C_AUTHN_WINNT,
 1419 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `RPC_C_AUTHZ_NONE` in this scope
     --> src\system_info.rs:1420:13
      |
 1420 |             RPC_C_AUTHZ_NONE,
      |             ^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1420 -             RPC_C_AUTHZ_NONE,
 1420 +             RPC_C_AUTHN_LEVEL,
      |

warning: unused import: `windows::Win32::Graphics::Gdi::*`
  --> src\system_info.rs:18:5
   |
18 | use windows::Win32::Graphics::Gdi::*;
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   |
   = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

error[E0308]: mismatched types
   --> src\system_info.rs:841:13
    |
838 |         if RegOpenKeyExW(
    |            ------------- arguments to this function are incorrect
...
841 |             0,
    |             ^ expected `Option<u32>`, found integer
    |
    = note: expected enum `std::option::Option<u32>`
               found type `{integer}`
note: function defined here
   --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
    |
376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY) ...
    |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
    |
841 |             Some(0),
    |             +++++ +

error[E0308]: arguments to this method are incorrect
    --> src\system_info.rs:1090:38
     |
1090 |         let services = match locator.ConnectServer(
     |                                      ^^^^^^^^^^^^^
1091 |             &PCWSTR(namespace.as_ptr()),
     |             --------------------------- expected `&BSTR`, found `&PCWSTR`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1092:13
     |
1092 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1093:13
     |
1093 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1094:13
     |
1094 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1096:13
     |
1096 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:6988:19
     |
6988 |     pub unsafe fn ConnectServer<P6>(&self, strnetworkresource: &windows_core::BSTR, struser: &windows_core::BSTR, strpassword: &wi...
     |                   ^^^^^^^^^^^^^

error[E0599]: no method named `SetProxyBlanket` found for struct `IWbemServices` in the current scope
    --> src\system_info.rs:1104:26
     |
1104 |         let _ = services.SetProxyBlanket(
     |                 ---------^^^^^^^^^^^^^^^ method not found in `IWbemServices`

error[E0061]: this method takes 4 arguments but 5 arguments were supplied
    --> src\system_info.rs:1119:27
     |
1119 |         let hr = services.ExecQuery(
     |                           ^^^^^^^^^
1120 |             &PCWSTR(query_lang.as_ptr()),
     |             ---------------------------- expected `&BSTR`, found `&PCWSTR`
1121 |             &PCWSTR(query.as_ptr()),
     |             ----------------------- expected `&BSTR`, found `&PCWSTR`
...
1124 |             &mut enumerator,
     |             --------------- unexpected argument #5 of type `&mut *mut _`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:8593:19
     |
8593 |     pub unsafe fn ExecQuery<P3>(&self, strquerylanguage: &windows_core::BSTR, strquery: &windows_core::BSTR, lflags: WBEM_GENERIC_...
     |                   ^^^^^^^^^
help: remove the extra argument
     |
1120 ~             /* &BSTR */,
1121 ~             /* &BSTR */,
1122 |             WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
1123 ~             None,
     |

error[E0599]: no associated function or constant named `from_raw` found for struct `windows::Win32::System::Wmi::IEnumWbemClassObject` in the current scope
    --> src\system_info.rs:1131:48
     |
1131 |         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
     |                                                ^^^^^^^^ associated function or constant not found in `windows::Win32::System::Wmi::IEnumWbemClassObject`
     |
     = help: items from traits can only be used if the trait is in scope
help: trait `Interface` which provides `from_raw` is implemented but not in scope; perhaps you want to import it
     |
   1 + use windows_core::interface::Interface;
     |
help: there is an associated function `from` with a similar name
     |
1131 -         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
1131 +         let enumerator = IEnumWbemClassObject::from(enumerator);
     |

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                    |
     |                    required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1149 -             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
1149 +             if obj.Get(PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-12241085249321851201.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                    |
     |                    required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1161 -             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
1161 +             if obj.Get(PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-12241085249321851201.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0425]: cannot find function, tuple struct or tuple variant `CoInitializeEx` in this scope
    --> src\system_info.rs:1187:13
     |
1187 |             CoInitializeEx(None, COINIT_MULTITHREADED)?;
     |             ^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `CoInitializeSecurity` in this scope
    --> src\system_info.rs:1188:13
     |
1188 |             CoInitializeSecurity(
     |             ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `CoUninitialize` in this scope
    --> src\system_info.rs:1207:18
     |
1207 |         unsafe { CoUninitialize() };
     |                  ^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `SysStringLen` in this scope
    --> src\system_info.rs:1219:23
     |
1219 |             let len = SysStringLen(bstr) as usize;
     |                       ^^^^^^^^^^^^ not found in this scope

error[E0308]: mismatched types
    --> src\system_info.rs:1298:13
     |
1295 |         if RegOpenKeyExW(
     |            ------------- arguments to this function are incorrect
...
1298 |             0,
     |             ^ expected `Option<u32>`, found integer
     |
     = note: expected enum `std::option::Option<u32>`
                found type `{integer}`
note: function defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
     |
 376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY)...
     |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
     |
1298 |             Some(0),
     |             +++++ +

error[E0308]: mismatched types
    --> src\system_info.rs:1347:13
     |
1344 |         if RegOpenKeyExW(
     |            ------------- arguments to this function are incorrect
...
1347 |             0,
     |             ^ expected `Option<u32>`, found integer
     |
     = note: expected enum `std::option::Option<u32>`
                found type `{integer}`
note: function defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
     |
 376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY)...
     |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
     |
1347 |             Some(0),
     |             +++++ +

error[E0308]: arguments to this method are incorrect
    --> src\system_info.rs:1405:38
     |
1405 |         let services = match locator.ConnectServer(
     |                                      ^^^^^^^^^^^^^
1406 |             &PCWSTR(namespace.as_ptr()),
     |             --------------------------- expected `&BSTR`, found `&PCWSTR`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1407:13
     |
1407 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1408:13
     |
1408 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1409:13
     |
1409 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1411:13
     |
1411 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:6988:19
     |
6988 |     pub unsafe fn ConnectServer<P6>(&self, strnetworkresource: &windows_core::BSTR, struser: &windows_core::BSTR, strpassword: &wi...
     |                   ^^^^^^^^^^^^^

error[E0599]: no method named `SetProxyBlanket` found for struct `IWbemServices` in the current scope
    --> src\system_info.rs:1418:26
     |
1418 |         let _ = services.SetProxyBlanket(
     |                 ---------^^^^^^^^^^^^^^^ method not found in `IWbemServices`

error[E0061]: this method takes 4 arguments but 5 arguments were supplied
    --> src\system_info.rs:1432:27
     |
1432 |         let hr = services.ExecQuery(
     |                           ^^^^^^^^^
1433 |             &PCWSTR(query_lang.as_ptr()),
     |             ---------------------------- expected `&BSTR`, found `&PCWSTR`
1434 |             &PCWSTR(query.as_ptr()),
     |             ----------------------- expected `&BSTR`, found `&PCWSTR`
...
1437 |             &mut enumerator,
     |             --------------- unexpected argument #5 of type `&mut *mut _`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:8593:19
     |
8593 |     pub unsafe fn ExecQuery<P3>(&self, strquerylanguage: &windows_core::BSTR, strquery: &windows_core::BSTR, lflags: WBEM_GENERIC_...
     |                   ^^^^^^^^^
help: remove the extra argument
     |
1433 ~             /* &BSTR */,
1434 ~             /* &BSTR */,
1435 |             WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
1436 ~             None,
     |

error[E0599]: no associated function or constant named `from_raw` found for struct `windows::Win32::System::Wmi::IEnumWbemClassObject` in the current scope
    --> src\system_info.rs:1444:48
     |
1444 |         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
     |                                                ^^^^^^^^ associated function or constant not found in `windows::Win32::System::Wmi::IEnumWbemClassObject`
     |
     = help: items from traits can only be used if the trait is in scope
help: trait `Interface` which provides `from_raw` is implemented but not in scope; perhaps you want to import it
     |
   1 + use windows_core::interface::Interface;
     |
help: there is an associated function `from` with a similar name
     |
1444 -         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
1444 +         let enumerator = IEnumWbemClassObject::from(enumerator);
     |

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                |
     |                required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                |
     |                required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1457 -         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
1457 +         if obj.Get(PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                |
     |                required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-12241085249321851201.txt'
     = note: consider using `--verbose` to print the full type name to the console

Some errors have detailed explanations: E0061, E0271, E0277, E0308, E0425, E0599.
For more information about an error, try `rustc --explain E0061`.
warning: `auraos` (bin "auraos") generated 1 warning
error: could not compile `auraos` (bin "auraos") due to 40 previous errors; 1 warning emitted
        Info File C:\Users\weiyao\AuraOS\backend\src\system_info.rs changed. Rebuilding application...
     Running DevCommand (`cargo  run --no-default-features --color always --`)
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
   --> src\system_info.rs:844:14
    |
844 |         ) == ERROR_SUCCESS
    |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
   --> src\system_info.rs:862:26
    |
862 |             if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
    |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_WINNT` in this scope
     --> src\system_info.rs:1105:13
      |
 1105 |             RPC_C_AUTHN_WINNT,
      |             ^^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1105 -             RPC_C_AUTHN_WINNT,
 1105 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `RPC_C_AUTHZ_NONE` in this scope
     --> src\system_info.rs:1106:13
      |
 1106 |             RPC_C_AUTHZ_NONE,
      |             ^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1106 -             RPC_C_AUTHZ_NONE,
 1106 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `COINIT_MULTITHREADED` in this scope
    --> src\system_info.rs:1187:34
     |
1187 |             CoInitializeEx(None, COINIT_MULTITHREADED)?;
     |                                  ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_LEVEL_DEFAULT` in this scope
    --> src\system_info.rs:1193:17
     |
1193 |                 RPC_C_AUTHN_LEVEL_DEFAULT,
     |                 ^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_IMP_LEVEL_IMPERSONATE` in this scope
    --> src\system_info.rs:1194:17
     |
1194 |                 RPC_C_IMP_LEVEL_IMPERSONATE,
     |                 ^^^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `EOAC_NONE` in this scope
    --> src\system_info.rs:1196:17
     |
1196 |                 EOAC_NONE,
     |                 ^^^^^^^^^
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\Graphics\Gdi\mod.rs:2442:1
     |
2442 | pub const CC_NONE: u32 = 0u32;
     | ---------------------- similarly named constant `CC_NONE` defined here
     |
help: a constant with a similar name exists
     |
1196 -                 EOAC_NONE,
1196 +                 CC_NONE,
     |

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1212:32
     |
1212 | fn variant_to_string(variant: &VARIANT) -> windows::core::Result<String> {
     |                                ^^^^^^^ not found in this scope

error[E0425]: cannot find value `VT_BSTR` in this scope
    --> src\system_info.rs:1214:56
     |
1214 |         if variant.Anonymous.Anonymous.Anonymous.vt == VT_BSTR.0 as u16 {
     |                                                        ^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1301:14
     |
1301 |         ) == ERROR_SUCCESS
     |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1322:26
     |
1322 |             if result == ERROR_SUCCESS && value_type == REG_SZ && value_size > 0 {
     |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1350:14
     |
1350 |         ) == ERROR_SUCCESS
     |              ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `ERROR_SUCCESS` in this scope
    --> src\system_info.rs:1371:26
     |
1371 |             if result == ERROR_SUCCESS && value_type == REG_DWORD && value_data > 0 {
     |                          ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `RPC_C_AUTHN_WINNT` in this scope
     --> src\system_info.rs:1419:13
      |
 1419 |             RPC_C_AUTHN_WINNT,
      |             ^^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1419 -             RPC_C_AUTHN_WINNT,
 1419 +             RPC_C_AUTHN_LEVEL,
      |

error[E0425]: cannot find value `RPC_C_AUTHZ_NONE` in this scope
     --> src\system_info.rs:1420:13
      |
 1420 |             RPC_C_AUTHZ_NONE,
      |             ^^^^^^^^^^^^^^^^
      |
     ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Com\mod.rs:11968:1
      |
11968 | pub struct RPC_C_AUTHN_LEVEL(pub u32);
      | ---------------------------- similarly named tuple struct `RPC_C_AUTHN_LEVEL` defined here
      |
help: a tuple struct with a similar name exists
      |
 1420 -             RPC_C_AUTHZ_NONE,
 1420 +             RPC_C_AUTHN_LEVEL,
      |

warning: unused import: `windows::Win32::Graphics::Gdi::*`
  --> src\system_info.rs:18:5
   |
18 | use windows::Win32::Graphics::Gdi::*;
   |     ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^
   |
   = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

error[E0308]: mismatched types
   --> src\system_info.rs:841:13
    |
838 |         if RegOpenKeyExW(
    |            ------------- arguments to this function are incorrect
...
841 |             0,
    |             ^ expected `Option<u32>`, found integer
    |
    = note: expected enum `std::option::Option<u32>`
               found type `{integer}`
note: function defined here
   --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
    |
376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY) ...
    |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
    |
841 |             Some(0),
    |             +++++ +

error[E0308]: arguments to this method are incorrect
    --> src\system_info.rs:1090:38
     |
1090 |         let services = match locator.ConnectServer(
     |                                      ^^^^^^^^^^^^^
1091 |             &PCWSTR(namespace.as_ptr()),
     |             --------------------------- expected `&BSTR`, found `&PCWSTR`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1092:13
     |
1092 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1093:13
     |
1093 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1094:13
     |
1094 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1096:13
     |
1096 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:6988:19
     |
6988 |     pub unsafe fn ConnectServer<P6>(&self, strnetworkresource: &windows_core::BSTR, struser: &windows_core::BSTR, strpassword: &wi...
     |                   ^^^^^^^^^^^^^

error[E0599]: no method named `SetProxyBlanket` found for struct `IWbemServices` in the current scope
    --> src\system_info.rs:1104:26
     |
1104 |         let _ = services.SetProxyBlanket(
     |                 ---------^^^^^^^^^^^^^^^ method not found in `IWbemServices`

error[E0061]: this method takes 4 arguments but 5 arguments were supplied
    --> src\system_info.rs:1119:27
     |
1119 |         let hr = services.ExecQuery(
     |                           ^^^^^^^^^
1120 |             &PCWSTR(query_lang.as_ptr()),
     |             ---------------------------- expected `&BSTR`, found `&PCWSTR`
1121 |             &PCWSTR(query.as_ptr()),
     |             ----------------------- expected `&BSTR`, found `&PCWSTR`
...
1124 |             &mut enumerator,
     |             --------------- unexpected argument #5 of type `&mut *mut _`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:8593:19
     |
8593 |     pub unsafe fn ExecQuery<P3>(&self, strquerylanguage: &windows_core::BSTR, strquery: &windows_core::BSTR, lflags: WBEM_GENERIC_...
     |                   ^^^^^^^^^
help: remove the extra argument
     |
1120 ~             /* &BSTR */,
1121 ~             /* &BSTR */,
1122 |             WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
1123 ~             None,
     |

error[E0599]: no associated function or constant named `from_raw` found for struct `windows::Win32::System::Wmi::IEnumWbemClassObject` in the current scope
    --> src\system_info.rs:1131:48
     |
1131 |         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
     |                                                ^^^^^^^^ associated function or constant not found in `windows::Win32::System::Wmi::IEnumWbemClassObject`
     |
     = help: items from traits can only be used if the trait is in scope
help: trait `Interface` which provides `from_raw` is implemented but not in scope; perhaps you want to import it
     |
   1 + use windows_core::interface::Interface;
     |
help: there is an associated function `from` with a similar name
     |
1131 -         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
1131 +         let enumerator = IEnumWbemClassObject::from(enumerator);
     |

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                    |
     |                    required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1149 -             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
1149 +             if obj.Get(PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1149:24
     |
1149 |             if obj.Get(&PCWSTR(prop_version.as_ptr()), 0, &mut var_version, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-3910487401337999724.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                    |
     |                    required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1161 -             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
1161 +             if obj.Get(PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1161:24
     |
1161 |             if obj.Get(&PCWSTR(prop_date.as_ptr()), 0, &mut var_date, None, None).is_ok() {
     |                    --- ^^^^^^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                    |
     |                    required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-3910487401337999724.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0425]: cannot find function, tuple struct or tuple variant `CoInitializeEx` in this scope
    --> src\system_info.rs:1187:13
     |
1187 |             CoInitializeEx(None, COINIT_MULTITHREADED)?;
     |             ^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `CoInitializeSecurity` in this scope
    --> src\system_info.rs:1188:13
     |
1188 |             CoInitializeSecurity(
     |             ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `CoUninitialize` in this scope
    --> src\system_info.rs:1207:18
     |
1207 |         unsafe { CoUninitialize() };
     |                  ^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find function, tuple struct or tuple variant `SysStringLen` in this scope
    --> src\system_info.rs:1219:23
     |
1219 |             let len = SysStringLen(bstr) as usize;
     |                       ^^^^^^^^^^^^ not found in this scope

error[E0308]: mismatched types
    --> src\system_info.rs:1298:13
     |
1295 |         if RegOpenKeyExW(
     |            ------------- arguments to this function are incorrect
...
1298 |             0,
     |             ^ expected `Option<u32>`, found integer
     |
     = note: expected enum `std::option::Option<u32>`
                found type `{integer}`
note: function defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
     |
 376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY)...
     |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
     |
1298 |             Some(0),
     |             +++++ +

error[E0308]: mismatched types
    --> src\system_info.rs:1347:13
     |
1344 |         if RegOpenKeyExW(
     |            ------------- arguments to this function are incorrect
...
1347 |             0,
     |             ^ expected `Option<u32>`, found integer
     |
     = note: expected enum `std::option::Option<u32>`
                found type `{integer}`
note: function defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Registry\mod.rs:376:15
     |
 376 | pub unsafe fn RegOpenKeyExW<P1>(hkey: HKEY, lpsubkey: P1, uloptions: Option<u32>, samdesired: REG_SAM_FLAGS, phkresult: *mut HKEY)...
     |               ^^^^^^^^^^^^^
help: try wrapping the expression in `Some`
     |
1347 |             Some(0),
     |             +++++ +

error[E0308]: arguments to this method are incorrect
    --> src\system_info.rs:1405:38
     |
1405 |         let services = match locator.ConnectServer(
     |                                      ^^^^^^^^^^^^^
1406 |             &PCWSTR(namespace.as_ptr()),
     |             --------------------------- expected `&BSTR`, found `&PCWSTR`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1407:13
     |
1407 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1408:13
     |
1408 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1409:13
     |
1409 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: expected `&BSTR`, found `Option<_>`
    --> src\system_info.rs:1411:13
     |
1411 |             None,
     |             ^^^^
     = note: expected reference `&BSTR`
                     found enum `std::option::Option<_>`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:6988:19
     |
6988 |     pub unsafe fn ConnectServer<P6>(&self, strnetworkresource: &windows_core::BSTR, struser: &windows_core::BSTR, strpassword: &wi...
     |                   ^^^^^^^^^^^^^

error[E0599]: no method named `SetProxyBlanket` found for struct `IWbemServices` in the current scope
    --> src\system_info.rs:1418:26
     |
1418 |         let _ = services.SetProxyBlanket(
     |                 ---------^^^^^^^^^^^^^^^ method not found in `IWbemServices`

error[E0061]: this method takes 4 arguments but 5 arguments were supplied
    --> src\system_info.rs:1432:27
     |
1432 |         let hr = services.ExecQuery(
     |                           ^^^^^^^^^
1433 |             &PCWSTR(query_lang.as_ptr()),
     |             ---------------------------- expected `&BSTR`, found `&PCWSTR`
1434 |             &PCWSTR(query.as_ptr()),
     |             ----------------------- expected `&BSTR`, found `&PCWSTR`
...
1437 |             &mut enumerator,
     |             --------------- unexpected argument #5 of type `&mut *mut _`
     |
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
     = note: expected reference `&BSTR`
                found reference `&PCWSTR`
note: method defined here
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:8593:19
     |
8593 |     pub unsafe fn ExecQuery<P3>(&self, strquerylanguage: &windows_core::BSTR, strquery: &windows_core::BSTR, lflags: WBEM_GENERIC_...
     |                   ^^^^^^^^^
help: remove the extra argument
     |
1433 ~             /* &BSTR */,
1434 ~             /* &BSTR */,
1435 |             WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY,
1436 ~             None,
     |

error[E0599]: no associated function or constant named `from_raw` found for struct `windows::Win32::System::Wmi::IEnumWbemClassObject` in the current scope
    --> src\system_info.rs:1444:48
     |
1444 |         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
     |                                                ^^^^^^^^ associated function or constant not found in `windows::Win32::System::Wmi::IEnumWbemClassObject`
     |
     = help: items from traits can only be used if the trait is in scope
help: trait `Interface` which provides `from_raw` is implemented but not in scope; perhaps you want to import it
     |
   1 + use windows_core::interface::Interface;
     |
help: there is an associated function `from` with a similar name
     |
1444 -         let enumerator = IEnumWbemClassObject::from_raw(enumerator);
1444 +         let enumerator = IEnumWbemClassObject::from(enumerator);
     |

error[E0271]: type mismatch resolving `<&PCWSTR as TypeKind>::TypeKind == CopyType`
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ expected `CopyType`, found `InterfaceType`
     |                |
     |                required by a bound introduced by this call
     |
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ the trait `windows::windows_core::imp::CanInto<PCWSTR>` is not implemented for `&PCWSTR`
     |                |
     |                required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\imp\can_into.rs:1:1
     |
   1 | pub trait CanInto<T>: Sized {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\param.rs:70:1
     |
  70 | pub trait CanInto<T>: Sized
     | --------------------------- this is the found trait
     = help: you can use `cargo tree` to explore your dependency tree
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
help: consider removing the leading `&`-reference
     |
1457 -         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
1457 +         if obj.Get(PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |

error[E0277]: the trait bound `&PCWSTR: Param<PCWSTR, windows::windows_core::CopyType>` is not satisfied
    --> src\system_info.rs:1457:20
     |
1457 |         if obj.Get(&PCWSTR(prop.as_ptr()), 0, &mut var, None, None).is_ok() {
     |                --- ^^^^^^^^^^^^^^^^^^^^^^ the trait `Interface` is not implemented for `&PCWSTR`
     |                |
     |                required by a bound introduced by this call
     |
note: there are multiple different versions of crate `windows_core` in the dependency graph
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.62.2\src\interface.rs:14:1
     |
  14 | pub unsafe trait Interface: Sized + Clone {
     | ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ this is the expected trait
     |
    ::: C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-core-0.52.0\src\interface.rs:7:1
     |
   7 | pub unsafe trait Interface: Sized {
     | --------------------------------- this is the trait that was imported
     = help: you can use `cargo tree` to explore your dependency tree
     = help: the following other types implement trait `Interface`:
               AdaptiveNotificationText
               AsyncIAdviseSink
               AsyncIAdviseSink2
               AsyncIMultiQI
               AsyncIPipeByte
               AsyncIPipeDouble
               AsyncIPipeLong
               AsyncIUnknown
             and 1649 others
     = note: required for `&PCWSTR` to implement `windows::windows_core::TypeKind`
     = note: required for `&PCWSTR` to implement `Param<PCWSTR, windows::windows_core::CopyType>`
note: required by a bound in `windows::Win32::System::Wmi::IWbemClassObject::Get`
    --> C:\Users\weiyao\.cargo\registry\src\index.crates.io-1949cf8c6b5b557f\windows-0.62.2\src\Windows\Win32\System\Wmi\mod.rs:5316:13
     |
5314 |     pub unsafe fn Get<P0>(&self, wszname: P0, lflags: i32, pval: *mut super::Variant::VARIANT, ptype: Option<*mut i32>, plflavor: ...
     |                   --- required by a bound in this associated function
5315 |     where
5316 |         P0: windows_core::Param<windows_core::PCWSTR>,
     |             ^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^^ required by this bound in `IWbemClassObject::Get`
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos.long-type-3910487401337999724.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0599]: no method named `as_bool` found for enum `Result<T, E>` in the current scope
    --> src\system_info.rs:1552:19
     |
1552 |         if result.as_bool() {
     |                   ^^^^^^^ method not found in `Result<(), windows::windows_core::Error>`

Some errors have detailed explanations: E0061, E0271, E0277, E0308, E0425, E0599.
For more information about an error, try `rustc --explain E0061`.
warning: `auraos` (bin "auraos") generated 1 warning
error: could not compile `auraos` (bin "auraos") due to 41 previous errors; 1 warning emitted
