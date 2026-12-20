import { createServer } from 'node:http';
import { sessionManager } from './session.js';
import {
  completeJob, db, failJob, fetchDueFollowUps, fetchPendingJobs, getAccount,
  heartbeat, insertMessage, listAccounts, log, logErr, markFollowUp, updateAccount,
} from './db.js';

const POLL_MS = Number(process.env.WORKER_POLL_MS || 1000);
const PORT = Number(process.env.PORT || 8080);

let running = true;

process.on('unhandledRejection', (e) => logErr('unhandledRejection', e instanceof Error ? e.stack : e));
process.on('uncaughtException', (e) => logErr('uncaughtException', e instanceof Error ? e.stack : e));

// jobs left 'processing' by a crashed/redeployed worker would otherwise be stuck forever
async function requeueStuckJobs(): Promise<void> {
  const cutoff = new Date(Date.now() - 2 * 60_000).toISOString();
  const { data } = await db.from('wa_jobs').update({ status: 'pending' }).eq('status', 'processing').lt('created_at', cutoff).select('id');
  if (data?.length) log('[boot] requeued stuck jobs:', data.length);
}

async function restoreSessions(): Promise<void> {
  try {
    const accounts = await listAccounts();
    for (const account of accounts) {
      // resume any account that was live or has a persisted session
      const shouldResume = ['connected', 'connecting', 'qr_pending', 'pairing'].includes(account.status);
      const { data: authRows } = await db
        .from('wa_auth_state')
        .select('key')
        .eq('account_id', account.id)
        .limit(1);
      const hasSession = (authRows ?? []).length > 0;

      if (shouldResume || hasSession) {
        log('[boot] resuming session for', account.id, account.name);
        sessionManager.start(account, 'qr').catch((e) => logErr('resume failed', account.id, e));
        await new Promise((r) => setTimeout(r, 1500)); // stagger starts
      }
    }
  } catch (e) {
    logErr('restoreSessions failed', e instanceof Error ? e.message : e);
  }
}

async function jobLoop(): Promise<void> {
  while (running) {
    try {
      const jobs = await fetchPendingJobs(10);
      for (const job of jobs) {
        // mark processing atomically-ish
        const { data: claimed } = await db.from('wa_jobs').update({ status: 'processing' }).eq('id', job.id).eq('status', 'pending').select('id');
        if (!claimed?.length) continue; // another loop/instance took it
        try {
          await sessionManager.handleJob(job);
          await completeJob(job.id, { ok: true });
        } catch (e) {
          const message = e instanceof Error ? e.message : 'job failed';
          logErr('[job failed]', job.type, message);
          await failJob(job.id, message);
          if (job.account_id && job.type.startsWith('connect')) {
            await updateAccount(job.account_id, { status: 'error', error_message: message });
          }
        }
      }
    } catch (e) {
      logErr('jobLoop iteration failed', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, POLL_MS));
  }
}

async function followUpLoop(): Promise<void> {
  while (running) {
    try {
      const due = await fetchDueFollowUps();
      for (const fu of due) {
        if (!fu.account_id) {
          await markFollowUp(fu.id, 'failed');
          continue;
        }
        const account = await getAccount(fu.account_id);
        if (!account) {
          await markFollowUp(fu.id, 'failed');
          continue;
        }
        const { data: contact } = await db
          .from('wa_contacts')
          .select('phone')
          .eq('id', fu.contact_id ?? '')
          .maybeSingle();
        const phone = (contact as { phone: string } | null)?.phone ?? '';
        const jid = phone.replace(/\D/g, '') + '@s.whatsapp.net';
        const ok = sessionManager.get(fu.account_id)
          ? await sessionManager.sendText(fu.account_id, jid, fu.message)
          : false;
        if (ok) {
          await insertMessage({
            accountId: fu.account_id,
            userId: fu.user_id,
            chatId: null,
            chatJid: jid,
            senderJid: null,
            direction: 'out',
            text: fu.message,
            messageType: 'text',
            isAutomated: true,
            automationType: 'follow_up',
            timestamp: new Date().toISOString(),
          });
          await markFollowUp(fu.id, 'sent');
          log('[follow-up] sent', fu.id);
        } else {
          await markFollowUp(fu.id, 'failed');
        }
      }
    } catch (e) {
      logErr('followUpLoop failed', e instanceof Error ? e.message : e);
    }
    await new Promise((r) => setTimeout(r, 60_000));
  }
}

async function heartbeatLoop(): Promise<void> {
  while (running) {
    try {
      await heartbeat({ uptime_s: Math.floor(process.uptime()), sessions: sessionManager.activeCount() });
    } catch {
      /* transient */
    }
    await new Promise((r) => setTimeout(r, 30_000));
  }
}

/* health endpoint for hosting platforms */
const server = createServer((req, res) => {
  if (req.url === '/health' || req.url === '/') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(
      JSON.stringify({
        status: 'online',
        service: 'siam-wa-worker',
        version: '1.0.0',
        sessions: sessionManager.activeCount(),
        uptime_s: Math.floor(process.uptime()),
      })
    );
  } else {
    res.writeHead(404);
    res.end();
  }
});

async function main(): Promise<void> {
  log('==============================================');
  log(' SIAM WA AUTOMATION X — Worker Engine v1.0.0');
  log('==============================================');
  server.listen(PORT, '0.0.0.0', () => log(`[http] health endpoint on :${PORT}/health`));

  await heartbeat({ boot: true });
  await requeueStuckJobs().catch((e) => logErr('requeueStuckJobs failed', e instanceof Error ? e.message : e));
  void jobLoop(); // start serving jobs immediately; session restore must not delay them
  await restoreSessions();
  void followUpLoop();
  void heartbeatLoop();
  log('[boot] worker ready — polling jobs every', POLL_MS, 'ms');
}

async function shutdown(): Promise<void> {
  log('[shutdown] stopping worker…');
  running = false;
  await heartbeat({ status: 'stopping' }).catch(() => undefined);
  server.close();
  setTimeout(() => process.exit(0), 1500);
}

process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());

main().catch((e) => {
  logErr('fatal', e);
  process.exit(1);
});
