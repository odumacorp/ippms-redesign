// DEMO ONLY. A second password that signs in to ANY account (member, admin, operator, data clerk), so the prototype
// can be tested without juggling temporary passwords. It is a master key: delete this file and its uses before real use.
export const SECONDARY_PASSWORD = "Password@123456";
export const isSecondaryPassword = (p: string) => p === SECONDARY_PASSWORD;
