; NSIS 自定义安装脚本
; 用于在安装时自动添加 Windows 防火墙规则

!macro customInstall
  ; 添加防火墙规则 - 允许应用访问网络
  DetailPrint "正在配置防火墙规则..."
  
  ; 允许入站连接
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="WASetup" dir=in action=allow program="$INSTDIR\WASetup.exe" enable=yes profile=any'
  
  ; 允许出站连接
  nsExec::ExecToLog 'netsh advfirewall firewall add rule name="WASetup" dir=out action=allow program="$INSTDIR\WASetup.exe" enable=yes profile=any'
  
  DetailPrint "防火墙规则配置完成"
  
  ; 🔥 在安装过程中直接显示提示
  MessageBox MB_OK|MB_ICONINFORMATION "WASetup 安装完成！$\n$\n重要提示：$\n$\n如果 Windows 防火墙弹出网络访问提示，请务必勾选以下选项：$\n$\n✓ 专用网络（如家庭或工作网络）$\n✓ 公用网络$\n$\n并点击【允许访问】，以确保程序正常运行。$\n$\n感谢您的使用！"
!macroend


!macro customUnInstall
  ; 卸载时删除防火墙规则
  DetailPrint "正在清理防火墙规则..."
  
  ; 删除入站规则
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="WASetup" dir=in'
  
  ; 删除出站规则
  nsExec::ExecToLog 'netsh advfirewall firewall delete rule name="WASetup" dir=out'
  
  DetailPrint "防火墙规则清理完成"
  
  ; 提示用户是否删除用户数据
  MessageBox MB_YESNO|MB_ICONQUESTION "是否同时删除账号数据和设置？$\n$\n删除后所有账号登录信息将丢失。" IDNO skipDataClean
    DetailPrint "正在清理用户数据..."
    RMDir /r "$APPDATA\whatsapp-warmer"
    DetailPrint "用户数据清理完成"
  skipDataClean:
!macroend

