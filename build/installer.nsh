!macro customInstall
  ; Create the live patch directory inside Program Files and grant standard Windows Users
  ; (*S-1-5-32-545) modify permissions so hot-patches download without UAC prompts.
  CreateDirectory "$INSTDIR\patch"
  nsExec::ExecToLog 'icacls "$INSTDIR\patch" /grant *S-1-5-32-545:(OI)(CI)M /T /C'
!macroend
