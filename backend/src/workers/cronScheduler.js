// Scheduling stays opt-in. Importing the application must never run background writes.
const cron = require('node-cron');
const scores = require('../modules/allocation/vulnerabilityService');
const log = require('../shared/utilities/logger');
const options = { timezone: 'Asia/Kolkata' };

class CronScheduler {
  static initCronJobs() {
    return [this.scheduleVulnerabilityUpdate(), this.scheduleUrgentCaseCheck()];
  }

  static scheduleVulnerabilityUpdate() {
    return cron.schedule(
      '0 0 * * *',
      async () => {
        try {
          const result = await this.runNow();
          await scores.sendEscalationAlerts(result.escalated);
        } catch {
          log('scores.refresh_failed', {}, 'error');
        }
      },
      options
    );
  }

  static scheduleUrgentCaseCheck() {
    return cron.schedule(
      '0 * * * *',
      async () => {
        try {
          const cases = await scores.getUrgentCases();
          if (cases.length) log('scores.urgent', { count: cases.length });
        } catch {
          log('scores.urgent_check_failed', {}, 'error');
        }
      },
      options
    );
  }

  static runNow() {
    return scores.updateAllScores();
  }
}

module.exports = CronScheduler;
