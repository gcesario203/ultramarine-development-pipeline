// One line of JSON for each fact, with the codes of the transfer and of the request and never a name, a document or an e-mail.
export const log = (event, details = {}) => console.log(JSON.stringify({ at: new Date().toISOString(), event, ...details }));
