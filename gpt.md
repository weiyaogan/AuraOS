PS C:\Users\weiyao\AuraOS> cmd.exe /k '"C:\Program Files\Microsoft Visual Studio\18\Community\Common7\Tools\VsDevCmd.bat" -arch=x64 -host_arch=x64'
**********************************************************************
** Visual Studio 2026 Developer Command Prompt v18.8.3
** Copyright (c) 2026 Microsoft Corporation
**********************************************************************

C:\Users\weiyao\AuraOS>where cl
C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC\14.51.36231\bin\Hostx64\x64\cl.exe

C:\Users\weiyao\AuraOS>where link
C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC\14.51.36231\bin\Hostx64\x64\link.exe

C:\Users\weiyao\AuraOS>where lib
C:\Program Files\Microsoft Visual Studio\18\Community\VC\Tools\MSVC\14.51.36231\bin\Hostx64\x64\lib.exe

C:\Users\weiyao\AuraOS>cd /d C:\Users\weiyao\AuraOS

C:\Users\weiyao\AuraOS>cargo check --manifest-path backend\Cargo.toml --all-targets
   Compiling vswhom-sys v0.1.3
   Compiling ring v0.17.14
   Compiling vswhom v0.1.0
   Compiling embed-resource v3.0.12
   Compiling tauri-winres v0.3.7
   Compiling tauri-build v2.7.4
   Compiling tauri v2.12.5
   Compiling auraos v0.1.0 (C:\Users\weiyao\AuraOS\backend)
   Compiling rustls v0.23.46
    Checking rustls-webpki v0.103.16
   Compiling tauri-plugin-fs v2.7.1
   Compiling tauri-plugin-notification v2.8.0
   Compiling tauri-plugin-shell v2.6.0
   Compiling tauri-plugin-process v2.4.0
   Compiling tauri-plugin-clipboard-manager v2.5.0
   Compiling tauri-plugin-global-shortcut v2.4.1
   Compiling tauri-plugin-http v2.8.3
   Compiling tauri-plugin-dialog v2.8.4
    Checking tokio-rustls v0.26.6
    Checking hyper-rustls v0.27.10
    Checking reqwest v0.12.28
error[E0425]: cannot find type `VARIANT` in this scope
   --> src\system_info.rs:948:32
    |
948 | fn variant_to_string(variant: &VARIANT) -> String {
    |                                ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1168:29
     |
1168 | fn variant_to_u32(variant: &VARIANT) -> u32 {
     |                             ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1435:29
     |
1435 | fn variant_to_u64(variant: &VARIANT) -> u64 {
     |                             ^^^^^^^ not found in this scope

error[E0425]: cannot find type `IWbemServices` in this scope
    --> src\system_info.rs:1440:47
     |
1440 | fn get_windows_partitions_for_disk(services: &IWbemServices, disk_device_id: &str) -> Vec<PartitionInfo> {
     |                                               ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `IEnumWbemClassObject` in this scope
    --> src\system_info.rs:1446:21
     |
1446 |     let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_...
     |                     ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `WBEM_FLAG_FORWARD_ONLY` in this scope
    --> src\system_info.rs:1446:100
     |
1446 | ...y(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                                  ^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `WBEM_FLAG_RETURN_IMMEDIATELY` in this scope
    --> src\system_info.rs:1446:125
     |
1446 | ..., WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `IWbemContext` in this scope
    --> src\system_info.rs:1446:163
     |
1446 | ...M_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                                       ^^^^^^^^^^^^ not found in this scope
     |
help: you might be missing a type parameter
     |
1440 | fn get_windows_partitions_for_disk<IWbemContext>(services: &IWbemServices, disk_device_id: &str) -> Vec<PartitionInfo> {
     |                                   ++++++++++++++

error[E0425]: cannot find type `IWbemClassObject` in this scope
    --> src\system_info.rs:1450:34
     |
1450 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
     |                                  ^^^^^^^^^^^^^^^^ not found in this scope
     |
help: you might be missing a type parameter
     |
1440 | fn get_windows_partitions_for_disk<IWbemClassObject>(services: &IWbemServices, disk_device_id: &str) -> Vec<PartitionInfo> {
     |                                   ++++++++++++++++++

error[E0425]: cannot find value `WBEM_INFINITE` in this scope
    --> src\system_info.rs:1451:43
     |
1451 |         let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                                           ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1457:31
     |
1457 |             let mut name_var: VARIANT = VARIANT::default();
     |                               ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1458:31
     |
1458 |             let mut size_var: VARIANT = VARIANT::default();
     |                               ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1459:31
     |
1459 |             let mut type_var: VARIANT = VARIANT::default();
     |                               ^^^^^^^ not found in this scope

error[E0425]: cannot find type `IWbemServices` in this scope
    --> src\system_info.rs:1490:53
     |
1490 | fn get_windows_mount_point_for_partition(services: &IWbemServices, partition_device_id: &str) -> Option<Strin...
     |                                                     ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `IEnumWbemClassObject` in this scope
    --> src\system_info.rs:1494:21
     |
1494 |     let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_...
     |                     ^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `WBEM_FLAG_FORWARD_ONLY` in this scope
    --> src\system_info.rs:1494:100
     |
1494 | ...y(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                                  ^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find value `WBEM_FLAG_RETURN_IMMEDIATELY` in this scope
    --> src\system_info.rs:1494:125
     |
1494 | ..., WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                               ^^^^^^^^^^^^^^^^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `IWbemContext` in this scope
    --> src\system_info.rs:1494:163
     |
1494 | ...M_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |                                       ^^^^^^^^^^^^ not found in this scope
     |
help: you might be missing a type parameter
     |
1490 | fn get_windows_mount_point_for_partition<IWbemContext>(services: &IWbemServices, partition_device_id: &str) -> Option<String> {
     |                                         ++++++++++++++

error[E0425]: cannot find type `IWbemClassObject` in this scope
    --> src\system_info.rs:1498:34
     |
1498 |         let mut objects: [Option<IWbemClassObject>; 1] = [None];
     |                                  ^^^^^^^^^^^^^^^^ not found in this scope
     |
help: you might be missing a type parameter
     |
1490 | fn get_windows_mount_point_for_partition<IWbemClassObject>(services: &IWbemServices, partition_device_id: &str) -> Option<String> {
     |                                         ++++++++++++++++++

error[E0425]: cannot find value `WBEM_INFINITE` in this scope
    --> src\system_info.rs:1499:43
     |
1499 |         let hr = unsafe { enumerator.Next(WBEM_INFINITE, &mut objects, &mut returned) };
     |                                           ^^^^^^^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1505:36
     |
1505 |             let mut device_id_var: VARIANT = VARIANT::default();
     |                                    ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1506:37
     |
1506 |             let mut free_space_var: VARIANT = VARIANT::default();
     |                                     ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1507:31
     |
1507 |             let mut size_var: VARIANT = VARIANT::default();
     |                               ^^^^^^^ not found in this scope

error[E0425]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1508:29
     |
1508 |             let mut fs_var: VARIANT = VARIANT::default();
     |                             ^^^^^^^ not found in this scope

warning: unused import: `Disks`
 --> src\system_info.rs:3:15
  |
3 | use sysinfo::{Disks, System};
  |               ^^^^^
  |
  = note: `#[warn(unused_imports)]` (part of `#[warn(unused)]`) on by default

warning: unused import: `windows::core::IUnknown`
   --> src\system_info.rs:840:9
    |
840 |     use windows::core::IUnknown;
    |         ^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::core::IUnknown`
   --> src\system_info.rs:957:9
    |
957 |     use windows::core::IUnknown;
    |         ^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::core::IUnknown`
    --> src\system_info.rs:1053:9
     |
1053 |     use windows::core::IUnknown;
     |         ^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::core::IUnknown`
    --> src\system_info.rs:1174:9
     |
1174 |     use windows::core::IUnknown;
     |         ^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::core::IUnknown`
    --> src\system_info.rs:1314:9
     |
1314 |     use windows::core::IUnknown;
     |         ^^^^^^^^^^^^^^^^^^^^^^^

error[E0308]: mismatched types
   --> src\system_info.rs:850:17
    |
850 |         if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
    |            --   ^ expected `HRESULT`, found integer
    |            |
    |            expected because this is `HRESULT`
    |
help: try wrapping the expression in `windows::windows_core::HRESULT`
    |
850 |         if hr < windows::windows_core::HRESULT(0) && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
    |                 +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:863:14
    |
863 |             &BSTR::from(r"ROOT\CIMV2"),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
863 -             &BSTR::from(r"ROOT\CIMV2"),
863 +             &HSTR::from(r"ROOT\CIMV2"),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:864:14
    |
864 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
864 -             &BSTR::from(""),
864 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:865:14
    |
865 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
865 -             &BSTR::from(""),
865 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:866:14
    |
866 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
866 -             &BSTR::from(""),
866 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:868:14
    |
868 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
868 -             &BSTR::from(""),
868 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:875:14
    |
875 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
875 -             &BSTR::from(""),
875 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:882:21
    |
882 | ...   let query = BSTR::from("SELECT Name, Manufacturer, CurrentClockSpeed, MaxClockSpeed FROM Win32_Processor");
    |                   ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
882 -         let query = BSTR::from("SELECT Name, Manufacturer, CurrentClockSpeed, MaxClockSpeed FROM Win32_Processor");
882 +         let query = HSTR::from("SELECT Name, Manufacturer, CurrentClockSpeed, MaxClockSpeed FROM Win32_Processor");
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:883:77
    |
883 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IM...
    |                                        ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
883 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
883 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
    |

error[E0308]: mismatched types
   --> src\system_info.rs:895:21
    |
895 |             if hr < 0 || returned == 0 {
    |                --   ^ expected `HRESULT`, found integer
    |                |
    |                expected because this is `HRESULT`
    |
help: try wrapping the expression in `windows::windows_core::HRESULT`
    |
895 |             if hr < windows::windows_core::HRESULT(0) || returned == 0 {
    |                     +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:901:47
    |
901 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
    |                                               ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
901 -                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
901 +                 let hr = unsafe { object.Get(&HSTR::from("Name"), 0, &mut name_var, None, None) };
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:907:47
    |
907 |                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |                                               ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
907 -                 let hr = unsafe { object.Get(&BSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
907 +                 let hr = unsafe { object.Get(&HSTR::from("Manufacturer"), 0, &mut manuf_var, None, None) };
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:913:47
    |
913 | ...   let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, None) };
    |                                     ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
913 -                 let hr = unsafe { object.Get(&BSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, None) };
913 +                 let hr = unsafe { object.Get(&HSTR::from("CurrentClockSpeed"), 0, &mut curr_freq_var, None, None) };
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:922:47
    |
922 |                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |                                               ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
922 -                 let hr = unsafe { object.Get(&BSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
922 +                 let hr = unsafe { object.Get(&HSTR::from("MaxClockSpeed"), 0, &mut max_freq_var, None, None) };
    |

error[E0782]: expected a type, found a trait
   --> src\system_info.rs:930:26
    |
930 |                 unsafe { IWbemClassObject_Impl::Release(&mut *object) };
    |                          ^^^^^^^^^^^^^^^^^^^^^
    |
help: you can add the `dyn` keyword if you want a trait object
    |
930 |                 unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
    |                          ++++                      +

error[E0782]: expected a type, found a trait
   --> src\system_info.rs:934:18
    |
934 |         unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
    |                  ^^^^^^^^^^^^^^^^^^^^^^^^^
    |
help: you can add the `dyn` keyword if you want a trait object
    |
934 |         unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
    |                  ++++                          +

error[E0782]: expected a type, found a trait
   --> src\system_info.rs:935:18
    |
935 |         unsafe { IWbemServices_Impl::Release(&mut services) };
    |                  ^^^^^^^^^^^^^^^^^^
    |
help: you can add the `dyn` keyword if you want a trait object
    |
935 |         unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
    |                  ++++                   +

error[E0782]: expected a type, found a trait
   --> src\system_info.rs:936:18
    |
936 |         unsafe { IWbemLocator_Impl::Release(&mut locator) };
    |                  ^^^^^^^^^^^^^^^^^
    |
help: you can add the `dyn` keyword if you want a trait object
    |
936 |         unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
    |                  ++++                  +

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:949:5
    |
949 |     BSTR::try_from(variant)
    |     ^^^^ use of undeclared type `BSTR`

error[E0308]: mismatched types
   --> src\system_info.rs:967:17
    |
967 |         if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
    |            --   ^ expected `HRESULT`, found integer
    |            |
    |            expected because this is `HRESULT`
    |
help: try wrapping the expression in `windows::windows_core::HRESULT`
    |
967 |         if hr < windows::windows_core::HRESULT(0) && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
    |                 +++++++++++++++++++++++++++++++ +

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
   --> src\system_info.rs:978:69
    |
956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
978 |             .map_err(|_| "Failed to create WbemLocator".to_string())?;
    |                                                                     ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
    |
    = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-17278455289459591098.txt'
    = note: consider using `--verbose` to print the full type name to the console

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:980:14
    |
980 |             &BSTR::from(r"ROOT\CIMV2"),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
980 -             &BSTR::from(r"ROOT\CIMV2"),
980 +             &HSTR::from(r"ROOT\CIMV2"),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:981:14
    |
981 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
981 -             &BSTR::from(""),
981 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:982:14
    |
982 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
982 -             &BSTR::from(""),
982 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:983:14
    |
983 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
983 -             &BSTR::from(""),
983 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:985:14
    |
985 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
985 -             &BSTR::from(""),
985 +             &HSTR::from(""),
    |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
   --> src\system_info.rs:987:62
    |
956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
987 |         ).map_err(|_| "Failed to connect to WMI".to_string())?;
    |                                                              ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
    |
    = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-17278455289459591098.txt'
    = note: consider using `--verbose` to print the full type name to the console

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:992:14
    |
992 |             &BSTR::from(""),
    |              ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
992 -             &BSTR::from(""),
992 +             &HSTR::from(""),
    |

error[E0433]: cannot find type `BSTR` in this scope
   --> src\system_info.rs:999:21
    |
999 |         let query = BSTR::from("SELECT Name, AdapterRAM, DriverVersion FROM Win32_VideoController");
    |                     ^^^^ use of undeclared type `BSTR`
    |
help: a struct with a similar name exists
    |
999 -         let query = BSTR::from("SELECT Name, AdapterRAM, DriverVersion FROM Win32_VideoController");
999 +         let query = HSTR::from("SELECT Name, AdapterRAM, DriverVersion FROM Win32_VideoController");
    |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1000:77
     |
1000 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_I...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1000 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1000 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1001:68
     |
 956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
     | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
1001 |             .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                    ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-17278455289459591098.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0308]: mismatched types
    --> src\system_info.rs:1009:21
     |
1009 |             if hr < 0 || returned == 0 {
     |                --   ^ expected `HRESULT`, found integer
     |                |
     |                expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1009 |             if hr < windows::windows_core::HRESULT(0) || returned == 0 {
     |                     +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1015:47
     |
1015 |                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
     |                                               ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1015 -                 let hr = unsafe { object.Get(&BSTR::from("Name"), 0, &mut name_var, None, None) };
1015 +                 let hr = unsafe { object.Get(&HSTR::from("Name"), 0, &mut name_var, None, None) };
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1032:26
     |
1032 |                 unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                          ^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1032 |                 unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
     |                          ++++                      +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1036:18
     |
1036 |         unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                  ^^^^^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1036 |         unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
     |                  ++++                          +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1037:18
     |
1037 |         unsafe { IWbemServices_Impl::Release(&mut services) };
     |                  ^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1037 |         unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
     |                  ++++                   +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1038:18
     |
1038 |         unsafe { IWbemLocator_Impl::Release(&mut locator) };
     |                  ^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1038 |         unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
     |                  ++++                  +

error[E0308]: mismatched types
    --> src\system_info.rs:1063:17
     |
1063 |         if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |            --   ^ expected `HRESULT`, found integer
     |            |
     |            expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1063 |         if hr < windows::windows_core::HRESULT(0) && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |                 +++++++++++++++++++++++++++++++ +

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1074:69
     |
1052 | fn get_windows_display_info() -> (Option<String>, Option<u32>) {
     | -------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1074 |             .map_err(|_| "Failed to create WbemLocator".to_string())?;
     |                                                                     ^ cannot use the `?` operator in a function that returns `(std::option::Option<std::string::String>, std::option::Option<u32>)`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1076:14
     |
1076 |             &BSTR::from(r"ROOT\CIMV2"),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1076 -             &BSTR::from(r"ROOT\CIMV2"),
1076 +             &HSTR::from(r"ROOT\CIMV2"),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1077:14
     |
1077 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1077 -             &BSTR::from(""),
1077 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1078:14
     |
1078 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1078 -             &BSTR::from(""),
1078 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1079:14
     |
1079 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1079 -             &BSTR::from(""),
1079 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1081:14
     |
1081 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1081 -             &BSTR::from(""),
1081 +             &HSTR::from(""),
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1083:62
     |
1052 | fn get_windows_display_info() -> (Option<String>, Option<u32>) {
     | -------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1083 |         ).map_err(|_| "Failed to connect to WMI".to_string())?;
     |                                                              ^ cannot use the `?` operator in a function that returns `(std::option::Option<std::string::String>, std::option::Option<u32>)`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1088:14
     |
1088 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1088 -             &BSTR::from(""),
1088 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1098:77
     |
1098 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM ...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1098 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1098 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1098:97
     |
1098 | ...ices.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDispl...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1098 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1098 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &HSTR::from("SELECT ScreenWidth, ScreenHeight FROM WmiMonitorBasicDisplayParams"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1099:68
     |
1052 | fn get_windows_display_info() -> (Option<String>, Option<u32>) {
     | -------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1099 |             .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                    ^ cannot use the `?` operator in a function that returns `(std::option::Option<std::string::String>, std::option::Option<u32>)`

error[E0308]: mismatched types
    --> src\system_info.rs:1104:21
     |
1104 |             if hr < 0 || returned == 0 {
     |                --   ^ expected `HRESULT`, found integer
     |                |
     |                expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1104 |             if hr < windows::windows_core::HRESULT(0) || returned == 0 {
     |                     +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1111:47
     |
1111 | ...   let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
     |                                     ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1111 -                 let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
1111 +                 let hr = unsafe { object.Get(&HSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1113:48
     |
1113 | ...   let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
     |                                      ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1113 -                 let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
1113 +                 let hr2 = unsafe { object.Get(&HSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1121:26
     |
1121 |                 unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                          ^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1121 |                 unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
     |                          ++++                      +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1125:18
     |
1125 |         unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                  ^^^^^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1125 |         unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
     |                  ++++                          +

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1128:81
     |
1128 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, Cu...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1128 -             let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1128 +             let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1128:101
     |
1128 | ...ices.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolut...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1128 -             let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &BSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1128 +             let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &HSTR::from("SELECT CurrentHorizontalResolution, CurrentVerticalResolution FROM Win32_VideoController"), WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1129:72
     |
1052 | fn get_windows_display_info() -> (Option<String>, Option<u32>) {
     | -------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1129 |                 .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                        ^ cannot use the `?` operator in a function that returns `(std::option::Option<std::string::String>, std::option::Option<u32>)`

error[E0308]: mismatched types
    --> src\system_info.rs:1134:25
     |
1134 |                 if hr < 0 || returned == 0 {
     |                    --   ^ expected `HRESULT`, found integer
     |                    |
     |                    expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1134 |                 if hr < windows::windows_core::HRESULT(0) || returned == 0 {
     |                         +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1139:51
     |
1139 | ...   let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
     |                                     ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1139 -                     let hr = unsafe { object.Get(&BSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
1139 +                     let hr = unsafe { object.Get(&HSTR::from("CurrentHorizontalResolution"), 0, &mut width_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1141:52
     |
1141 | ...   let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
     |                                      ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1141 -                     let hr2 = unsafe { object.Get(&BSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
1141 +                     let hr2 = unsafe { object.Get(&HSTR::from("CurrentVerticalResolution"), 0, &mut height_var, None, None) };
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1149:30
     |
1149 |                     unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                              ^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1149 |                     unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
     |                              ++++                      +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1152:22
     |
1152 |             unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                      ^^^^^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1152 |             unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
     |                      ++++                          +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1155:18
     |
1155 |         unsafe { IWbemServices_Impl::Release(&mut services) };
     |                  ^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1155 |         unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
     |                  ++++                   +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1156:18
     |
1156 |         unsafe { IWbemLocator_Impl::Release(&mut locator) };
     |                  ^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1156 |         unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
     |                  ++++                  +

error[E0308]: mismatched types
    --> src\system_info.rs:1184:17
     |
1184 |         if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |            --   ^ expected `HRESULT`, found integer
     |            |
     |            expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1184 |         if hr < windows::windows_core::HRESULT(0) && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |                 +++++++++++++++++++++++++++++++ +

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1195:69
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1195 |             .map_err(|_| "Failed to create WbemLocator".to_string())?;
     |                                                                     ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-8652655051493902310.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1197:14
     |
1197 |             &BSTR::from(r"ROOT\CIMV2"),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1197 -             &BSTR::from(r"ROOT\CIMV2"),
1197 +             &HSTR::from(r"ROOT\CIMV2"),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1198:14
     |
1198 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1198 -             &BSTR::from(""),
1198 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1199:14
     |
1199 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1199 -             &BSTR::from(""),
1199 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1200:14
     |
1200 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1200 -             &BSTR::from(""),
1200 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1202:14
     |
1202 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1202 -             &BSTR::from(""),
1202 +             &HSTR::from(""),
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1204:62
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1204 |         ).map_err(|_| "Failed to connect to WMI".to_string())?;
     |                                                              ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-8652655051493902310.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1209:14
     |
1209 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1209 -             &BSTR::from(""),
1209 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1216:21
     |
1216 | ...   let query = BSTR::from("SELECT Caption, Version, BuildNumber, OperatingSystemSKU FROM Win32_OperatingSy...
     |                   ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1216 -         let query = BSTR::from("SELECT Caption, Version, BuildNumber, OperatingSystemSKU FROM Win32_OperatingSystem");
1216 +         let query = HSTR::from("SELECT Caption, Version, BuildNumber, OperatingSystemSKU FROM Win32_OperatingSystem");
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1217:77
     |
1217 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_I...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1217 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1217 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1218:68
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1218 |             .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                    ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-92fbad539e2b8cd3.long-type-8652655051493902310.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0308]: mismatched types
    --> src\system_info.rs:1228:21
     |
1228 |             if hr < 0 || returned == 0 {
     |                --   ^ expected `HRESULT`, found integer
     |                |
     |                expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1228 |             if hr < windows::windows_core::HRESULT(0) || returned == 0 {
     |                     +++++++++++++++++++++++++++++++ +

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1238:48
     |
1238 |                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1238 -                 let hr1 = unsafe { object.Get(&BSTR::from("Caption"), 0, &mut caption_var, None, None) };
1238 +                 let hr1 = unsafe { object.Get(&HSTR::from("Caption"), 0, &mut caption_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1239:48
     |
1239 |                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1239 -                 let hr2 = unsafe { object.Get(&BSTR::from("Version"), 0, &mut version_var, None, None) };
1239 +                 let hr2 = unsafe { object.Get(&HSTR::from("Version"), 0, &mut version_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1240:48
     |
1240 |                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1240 -                 let hr3 = unsafe { object.Get(&BSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
1240 +                 let hr3 = unsafe { object.Get(&HSTR::from("BuildNumber"), 0, &mut build_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1241:48
     |
1241 |                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1241 -                 let hr4 = unsafe { object.Get(&BSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
1241 +                 let hr4 = unsafe { object.Get(&HSTR::from("OperatingSystemSKU"), 0, &mut sku_var, None, None) };
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1260:26
     |
1260 |                 unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                          ^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1260 |                 unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
     |                          ++++                      +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1264:18
     |
1264 |         unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                  ^^^^^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1264 |         unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
     |                  ++++                          +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1265:18
     |
1265 |         unsafe { IWbemServices_Impl::Release(&mut services) };
     |                  ^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1265 |         unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
     |                  ++++                   +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1266:18
     |
1266 |         unsafe { IWbemLocator_Impl::Release(&mut locator) };
     |                  ^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1266 |         unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
     |                  ++++                  +

error[E0308]: mismatched types
    --> src\system_info.rs:1324:17
     |
1324 |         if hr < 0 && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |            --   ^ expected `HRESULT`, found integer
     |            |
     |            expected because this is `HRESULT`
     |
help: try wrapping the expression in `windows::windows_core::HRESULT`
     |
1324 |         if hr < windows::windows_core::HRESULT(0) && hr != S_FALSE && hr != RPC_E_CHANGED_MODE {
     |                 +++++++++++++++++++++++++++++++ +

error[E0425]: cannot find function `fallback_storage_info` in this scope
    --> src\system_info.rs:1325:20
     |
 788 | fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
     | -------------------------------------------------- similarly named function `collect_storage_info` defined here
...
1325 |             return fallback_storage_info();
     |                    ^^^^^^^^^^^^^^^^^^^^^
     |
help: a function with a similar name exists
     |
1325 -             return fallback_storage_info();
1325 +             return collect_storage_info();
     |

error[E0425]: cannot find function `fallback_storage_info` in this scope
    --> src\system_info.rs:1331:20
     |
 788 | fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
     | -------------------------------------------------- similarly named function `collect_storage_info` defined here
...
1331 |             return fallback_storage_info();
     |                    ^^^^^^^^^^^^^^^^^^^^^
     |
help: a function with a similar name exists
     |
1331 -             return fallback_storage_info();
1331 +             return collect_storage_info();
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1337:14
     |
1337 |             &BSTR::from(r"ROOT\CIMV2"),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1337 -             &BSTR::from(r"ROOT\CIMV2"),
1337 +             &HSTR::from(r"ROOT\CIMV2"),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1338:14
     |
1338 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1338 -             &BSTR::from(""),
1338 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1339:14
     |
1339 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1339 -             &BSTR::from(""),
1339 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1340:14
     |
1340 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1340 -             &BSTR::from(""),
1340 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1342:14
     |
1342 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1342 -             &BSTR::from(""),
1342 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1349:14
     |
1349 |             &BSTR::from(""),
     |              ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1349 -             &BSTR::from(""),
1349 +             &HSTR::from(""),
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1356:21
     |
1356 |         let query = BSTR::from("SELECT DeviceID, Model, Size, MediaType, InterfaceType FROM Win32_DiskDrive");
     |                     ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1356 -         let query = BSTR::from("SELECT DeviceID, Model, Size, MediaType, InterfaceType FROM Win32_DiskDrive");
1356 +         let query = HSTR::from("SELECT DeviceID, Model, Size, MediaType, InterfaceType FROM Win32_DiskDrive");
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1357:77
     |
1357 | ...ject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_I...
     |                                        ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1357 -         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
1357 +         let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&HSTR::from("WQL"), &query, WBEM_FLAG_FORWARD_ONLY | WBEM_FLAG_RETURN_IMMEDIATELY, None::<&IWbemContext>) }
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1359:26
     |
1359 |                 unsafe { IWbemServices_Impl::Release(&mut services) };
     |                          ^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1359 |                 unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
     |                          ++++                   +

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
   --> src\system_info.rs:978:69
    |
956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
978 |             .map_err(|_| "Failed to create WbemLocator".to_string())?;
    |                                                                     ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
    |
    = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-8769393923206418994.txt'
    = note: consider using `--verbose` to print the full type name to the console

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
   --> src\system_info.rs:987:62
    |
956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
    | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
987 |         ).map_err(|_| "Failed to connect to WMI".to_string())?;
    |                                                              ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
    |
    = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-8769393923206418994.txt'
    = note: consider using `--verbose` to print the full type name to the console

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1001:68
     |
 956 | fn get_windows_gpu_info() -> (Option<String>, Option<String>, Vec<GpuAdapter>) {
     | ------------------------------------------------------------------------------ this function should return `Result` or `Option` to accept `?`
...
1001 |             .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                    ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Vec<GpuAdapter>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-8769393923206418994.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1360:26
     |
1360 |                 unsafe { IWbemLocator_Impl::Release(&mut locator) };
     |                          ^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1360 |                 unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
     |                          ++++                  +

error[E0425]: cannot find function `fallback_storage_info` in this scope
    --> src\system_info.rs:1362:17
     |
 788 | fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
     | -------------------------------------------------- similarly named function `collect_storage_info` defined here
...
1362 |                 fallback_storage_info()
     |                 ^^^^^^^^^^^^^^^^^^^^^
     |
help: a function with a similar name exists
     |
1362 -                 fallback_storage_info()
1362 +                 collect_storage_info()
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1382:48
     |
1382 |                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1382 -                 let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
1382 +                 let hr1 = unsafe { object.Get(&HSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1383:48
     |
1383 |                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1383 -                 let hr2 = unsafe { object.Get(&BSTR::from("Model"), 0, &mut model_var, None, None) };
1383 +                 let hr2 = unsafe { object.Get(&HSTR::from("Model"), 0, &mut model_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1384:48
     |
1384 |                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1384 -                 let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
1384 +                 let hr3 = unsafe { object.Get(&HSTR::from("Size"), 0, &mut size_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1385:48
     |
1385 |                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |                                                ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1385 -                 let hr4 = unsafe { object.Get(&BSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
1385 +                 let hr4 = unsafe { object.Get(&HSTR::from("MediaType"), 0, &mut media_type_var, None, None) };
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1386:48
     |
1386 | ...   let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None) };
     |                                      ^^^^ use of undeclared type `BSTR`
     |
help: a struct with a similar name exists
     |
1386 -                 let hr5 = unsafe { object.Get(&BSTR::from("InterfaceType"), 0, &mut interface_var, None, None) };
1386 +                 let hr5 = unsafe { object.Get(&HSTR::from("InterfaceType"), 0, &mut interface_var, None, None) };
     |

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1417:26
     |
1417 |                 unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                          ^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1417 |                 unsafe { <dyn IWbemClassObject_Impl>::Release(&mut *object) };
     |                          ++++                      +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1421:18
     |
1421 |         unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                  ^^^^^^^^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1421 |         unsafe { <dyn IEnumWbemClassObject_Impl>::Release(&mut enumerator) };
     |                  ++++                          +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1422:18
     |
1422 |         unsafe { IWbemServices_Impl::Release(&mut services) };
     |                  ^^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1422 |         unsafe { <dyn IWbemServices_Impl>::Release(&mut services) };
     |                  ++++                   +

error[E0782]: expected a type, found a trait
    --> src\system_info.rs:1423:18
     |
1423 |         unsafe { IWbemLocator_Impl::Release(&mut locator) };
     |                  ^^^^^^^^^^^^^^^^^
     |
help: you can add the `dyn` keyword if you want a trait object
     |
1423 |         unsafe { <dyn IWbemLocator_Impl>::Release(&mut locator) };
     |                  ++++                  +

error[E0425]: cannot find function `fallback_storage_info` in this scope
    --> src\system_info.rs:1427:13
     |
 788 | fn collect_storage_info() -> Vec<PhysicalDiskInfo> {
     | -------------------------------------------------- similarly named function `collect_storage_info` defined here
...
1427 |             fallback_storage_info()
     |             ^^^^^^^^^^^^^^^^^^^^^
     |
help: a function with a similar name exists
     |
1427 -             fallback_storage_info()
1427 +             collect_storage_info()
     |

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1444:17
     |
1444 |     let query = BSTR::from(&query_str);
     |                 ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1446:73
     |
1446 |     let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_...
     |                                                                         ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1457:41
     |
1457 |             let mut name_var: VARIANT = VARIANT::default();
     |                                         ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1458:41
     |
1458 |             let mut size_var: VARIANT = VARIANT::default();
     |                                         ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1459:41
     |
1459 |             let mut type_var: VARIANT = VARIANT::default();
     |                                         ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1461:44
     |
1461 |             let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut name_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1462:44
     |
1462 |             let hr2 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1463:44
     |
1463 |             let hr3 = unsafe { object.Get(&BSTR::from("Type"), 0, &mut type_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `IWbemClassObject_Impl` in this scope
    --> src\system_info.rs:1481:22
     |
1481 |             unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                      ^^^^^^^^^^^^^^^^^^^^^ use of undeclared type `IWbemClassObject_Impl`

error[E0433]: cannot find type `IEnumWbemClassObject_Impl` in this scope
    --> src\system_info.rs:1485:14
     |
1485 |     unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |              ^^^^^^^^^^^^^^^^^^^^^^^^^ use of undeclared type `IEnumWbemClassObject_Impl`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1492:17
     |
1492 |     let query = BSTR::from(&query_str);
     |                 ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1494:73
     |
1494 |     let enumerator: IEnumWbemClassObject = unsafe { services.ExecQuery(&BSTR::from("WQL"), &query, WBEM_FLAG_...
     |                                                                         ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1505:46
     |
1505 |             let mut device_id_var: VARIANT = VARIANT::default();
     |                                              ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1506:47
     |
1506 |             let mut free_space_var: VARIANT = VARIANT::default();
     |                                               ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1507:41
     |
1507 |             let mut size_var: VARIANT = VARIANT::default();
     |                                         ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `VARIANT` in this scope
    --> src\system_info.rs:1508:39
     |
1508 |             let mut fs_var: VARIANT = VARIANT::default();
     |                                       ^^^^^^^ use of undeclared type `VARIANT`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1510:44
     |
1510 |             let hr1 = unsafe { object.Get(&BSTR::from("DeviceID"), 0, &mut device_id_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1511:44
     |
1511 |             let hr2 = unsafe { object.Get(&BSTR::from("FreeSpace"), 0, &mut free_space_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1512:44
     |
1512 |             let hr3 = unsafe { object.Get(&BSTR::from("Size"), 0, &mut size_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `BSTR` in this scope
    --> src\system_info.rs:1513:44
     |
1513 |             let hr4 = unsafe { object.Get(&BSTR::from("FileSystem"), 0, &mut fs_var, None, None) };
     |                                            ^^^^ use of undeclared type `BSTR`

error[E0433]: cannot find type `IWbemClassObject_Impl` in this scope
    --> src\system_info.rs:1520:22
     |
1520 |             unsafe { IWbemClassObject_Impl::Release(&mut *object) };
     |                      ^^^^^^^^^^^^^^^^^^^^^ use of undeclared type `IWbemClassObject_Impl`

error[E0433]: cannot find type `IEnumWbemClassObject_Impl` in this scope
    --> src\system_info.rs:1521:22
     |
1521 |             unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |                      ^^^^^^^^^^^^^^^^^^^^^^^^^ use of undeclared type `IEnumWbemClassObject_Impl`

error[E0433]: cannot find type `IEnumWbemClassObject_Impl` in this scope
    --> src\system_info.rs:1529:14
     |
1529 |     unsafe { IEnumWbemClassObject_Impl::Release(&mut enumerator) };
     |              ^^^^^^^^^^^^^^^^^^^^^^^^^ use of undeclared type `IEnumWbemClassObject_Impl`

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1195:69
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1195 |             .map_err(|_| "Failed to create WbemLocator".to_string())?;
     |                                                                     ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-12684349270481989512.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1204:62
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1204 |         ).map_err(|_| "Failed to connect to WMI".to_string())?;
     |                                                              ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-12684349270481989512.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0277]: the `?` operator can only be used in a function that returns `Result` or `Option` (or another type that implements `FromResidual`)
    --> src\system_info.rs:1218:68
     |
1173 | fn get_windows_os_info() -> (Option<String>, Option<String>, Option<String>) {
     | ---------------------------------------------------------------------------- this function should return `Result` or `Option` to accept `?`
...
1218 |             .map_err(|_| "Failed to execute WMI query".to_string())?;
     |                                                                    ^ cannot use the `?` operator in a function that returns `(Option<String>, Option<String>, Option<String>)`
     |
     = note: the full name for the type has been written to 'C:\Users\weiyao\AuraOS\backend\target\debug\deps\auraos-7977fa2b8a3de03d.long-type-12684349270481989512.txt'
     = note: consider using `--verbose` to print the full type name to the console

error[E0425]: cannot find function `parse_lspci_line` in this scope
    --> src\system_info.rs:1567:22
     |
1567 |         let result = parse_lspci_line(line);
     |                      ^^^^^^^^^^^^^^^^
...
1585 |     fn parse_lspci_line_amd() {
     |     ------------------------- similarly named constant `parse_lspci_line_amd` defined here
     |
help: a constant with a similar name exists
     |
1567 |         let result = parse_lspci_line_amd(line);
     |                                      ++++

error[E0425]: cannot find function `parse_lspci_line` in this scope
    --> src\system_info.rs:1577:22
     |
1577 |         let result = parse_lspci_line(line);
     |                      ^^^^^^^^^^^^^^^^
...
1585 |     fn parse_lspci_line_amd() {
     |     ------------------------- similarly named constant `parse_lspci_line_amd` defined here
     |
help: a constant with a similar name exists
     |
1577 |         let result = parse_lspci_line_amd(line);
     |                                      ++++

error[E0425]: cannot find function `parse_lspci_line` in this scope
    --> src\system_info.rs:1587:22
     |
1587 |         let result = parse_lspci_line(line);
     |                      ^^^^^^^^^^^^^^^^ not found in this scope

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:844:9
    |
844 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
   --> src\system_info.rs:961:9
    |
961 |     use windows::Win32::System::Ole::*;
    |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1057:9
     |
1057 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused import: `windows::Win32::System::Ole`
    --> src\system_info.rs:1178:9
     |
1178 |     use windows::Win32::System::Ole::*;
     |         ^^^^^^^^^^^^^^^^^^^^^^^^^^^

warning: unused variable: `cpus`
   --> src\system_info.rs:211:5
    |
211 |     cpus: &[sysinfo::Cpu],
    |     ^^^^ help: if this is intentional, prefix it with an underscore: `_cpus`
    |
    = note: `#[warn(unused_variables)]` (part of `#[warn(unused)]`) on by default

Some errors have detailed explanations: E0277, E0308, E0425, E0433, E0782.
For more information about an error, try `rustc --explain E0277`.
warning: `auraos` (bin "auraos") generated 11 warnings
error: could not compile `auraos` (bin "auraos") due to 156 previous errors; 11 warnings emitted
warning: build failed, waiting for other jobs to finish...
warning: `auraos` (bin "auraos" test) generated 11 warnings (11 duplicates)
error: could not compile `auraos` (bin "auraos" test) due to 159 previous errors; 11 warnings emitted

C:\Users\weiyao\AuraOS>

