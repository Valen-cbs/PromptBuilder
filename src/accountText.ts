import type { Language } from './i18n';

export const accountText = {
  en: ['Reset password', 'Send reset link', 'If the account exists, check your email for a reset link.', 'Choose a new password', 'Password updated.', 'Email verification code', 'Verify code', 'Connection to the sign-in service failed. Try again.'],
  es: ['Restablecer contraseña', 'Enviar enlace de recuperación', 'Si existe la cuenta, vas a recibir un enlace para restablecer la contraseña.', 'Elegí una contraseña nueva', 'Contraseña actualizada.', 'Código de verificación del correo', 'Verificar código', 'Falló la conexión con el servicio de acceso. Probá de nuevo.'],
  fr: ['Réinitialiser le mot de passe', 'Envoyer le lien de réinitialisation', 'Si le compte existe, vérifiez votre messagerie.', 'Choisissez un nouveau mot de passe', 'Mot de passe mis à jour.', 'Code de vérification par e-mail', 'Vérifier le code', 'Le service de connexion est inaccessible. Réessayez.'],
  pt: ['Redefinir senha', 'Enviar link de redefinição', 'Se a conta existir, verifique seu e-mail.', 'Escolha uma nova senha', 'Senha atualizada.', 'Código de verificação por e-mail', 'Verificar código', 'A conexão com o serviço de login falhou. Tente novamente.'],
  it: ['Reimposta password', 'Invia link di ripristino', 'Se l’account esiste, controlla la tua email.', 'Scegli una nuova password', 'Password aggiornata.', 'Codice di verifica email', 'Verifica codice', 'Connessione al servizio di accesso non riuscita. Riprova.'],
  de: ['Passwort zurücksetzen', 'Link zum Zurücksetzen senden', 'Falls das Konto existiert, prüfe deine E-Mails.', 'Wähle ein neues Passwort', 'Passwort aktualisiert.', 'E-Mail-Bestätigungscode', 'Code bestätigen', 'Verbindung zum Anmeldedienst fehlgeschlagen. Versuche es erneut.'],
  ru: ['Сбросить пароль', 'Отправить ссылку для сброса', 'Если аккаунт существует, проверьте почту.', 'Выберите новый пароль', 'Пароль обновлён.', 'Код подтверждения почты', 'Проверить код', 'Не удалось подключиться к службе входа. Повторите попытку.'],
  'zh-Hans': ['重置密码', '发送重置链接', '如果账户存在，请查收重置邮件。', '设置新密码', '密码已更新。', '邮箱验证码', '验证验证码', '连接登录服务失败，请重试。'],
  ja: ['パスワードを再設定', '再設定リンクを送信', 'アカウントが存在する場合は、メールをご確認ください。', '新しいパスワードを設定', 'パスワードを更新しました。', 'メール確認コード', 'コードを確認', 'ログインサービスに接続できませんでした。再試行してください。']
} satisfies Record<Language, [string, string, string, string, string, string, string, string]>;
