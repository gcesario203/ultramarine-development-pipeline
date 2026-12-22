import { createNotices } from './notices.mjs';
import { createNotifier } from './notifier.mjs';
import { post } from './post.mjs';

const customers = {
  floricultura: { url: 'https://floricultura.example.com/avisos' },
  papelaria: { url: 'https://papelaria.example.com/avisos' },
};
const notifier = createNotifier({ notices: createNotices(), customers, post, now: Date.now });
setInterval(() => notifier.tick(), 60_000);
