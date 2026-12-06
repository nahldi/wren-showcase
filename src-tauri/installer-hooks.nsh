; Installer hooks for Wren.
;
; Windows only shows a notification from an app id it recognises, and for an app that is not
; packaged the thing that makes an id real is a Start menu shortcut carrying
; System.AppUserModel.ID. NSIS cannot write that property without an extra plugin, so the app
; writes it itself: these hooks just call it at the right moment. The app also repairs the
; shortcut on startup if it is missing, so a copy that was never installed still works.

!macro NSIS_HOOK_POSTINSTALL
  DetailPrint "Registering Wren with Windows"
  ; Overwrites the plain shortcut the installer just made with one that carries the app id.
  nsExec::ExecToLog '"$INSTDIR\wren.exe" --register-shell'
  Pop $0
!macroend

!macro NSIS_HOOK_PREUNINSTALL
  DetailPrint "Removing the Start menu shortcut and the registry entries"
  ; Takes the shortcut, the launch-at-login entry, the app id and the wren:// protocol.
  ; Settings and history in %APPDATA%\Wren are the user's data and are left alone.
  nsExec::ExecToLog '"$INSTDIR\wren.exe" --unregister-shell'
  Pop $0
!macroend
