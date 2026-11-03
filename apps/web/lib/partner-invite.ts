// Share links for the partner's invitation message. No recipient is filled in: the partner picks the contact.
export function inviteLinks(message: string): { whatsapp: string; email: string } {
  return {
    whatsapp: `https://wa.me/?text=${encodeURIComponent(message)}`,
    email: `mailto:?${new URLSearchParams({ subject: "Diagnóstico gratuito de segurança digital", body: message }).toString().replace(/\+/g, "%20")}`,
  };
}
