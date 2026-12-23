const FOOTER = [
  "This message was sent by TeleRadiology.",
  "For privacy it contains no patient information.",
];

export function renderResetEmail(link: string): { subject: string; text: string } {
  return {
    subject: "[TeleRadiology] Reset your password",
    text: [
      "We received a request to reset the password of your TeleRadiology account.",
      "",
      "Open this link to choose a new password. It can be used once and expires in 30 minutes:",
      link,
      "",
      "If you did not ask for this, ignore this email. Your password stays unchanged.",
      "",
      ...FOOTER,
    ].join("\n"),
  };
}

export function renderVerifyEmail(link: string): { subject: string; text: string } {
  return {
    subject: "[TeleRadiology] Confirm your email address",
    text: [
      "Please confirm your email address for your TeleRadiology account.",
      "",
      "Open this link and press the confirm button. It can be used once and expires in 24 hours:",
      link,
      "",
      "If you did not register, ignore this email.",
      "",
      ...FOOTER,
    ].join("\n"),
  };
}

export function renderPasswordChangedEmail(): { subject: string; text: string } {
  return {
    subject: "[TeleRadiology] Your password was changed",
    text: [
      "The password of your TeleRadiology account was just changed, and every device was signed out.",
      "",
      "If this was you, no action is needed.",
      "If it was not you, contact your administrator immediately.",
      "",
      ...FOOTER,
    ].join("\n"),
  };
}