const twilio = require('twilio');
const Alert = require('../models/Alert');
const User = require('../models/User');
const env = require('../config/env');

const isTwilioConfigured = () =>
  Boolean(env.twilio.accountSid && env.twilio.authToken);

const getTwilioClient = () => {
  if (!isTwilioConfigured()) return null;
  return twilio(env.twilio.accountSid, env.twilio.authToken);
};

const formatWhatsAppRecipient = (phone) => {
  if (!phone) return '';
  return phone.startsWith('whatsapp:') ? phone : `whatsapp:${phone}`;
};

const sendExternalNotification = async ({ channel, to, body }) => {
  if (!to) {
    return {
      channel,
      status: 'skipped-no-recipient',
      recipient: '',
      sidOrDetail: 'No recipient phone number configured',
      sentAt: new Date(),
    };
  }

  const client = getTwilioClient();
  if (!client) {
    return {
      channel,
      status: 'not-sent-unconfigured',
      recipient: to,
      sidOrDetail: 'Twilio credentials not configured; external message was not sent',
      sentAt: new Date(),
    };
  }

  try {
    const from =
      channel === 'whatsapp' ? env.twilio.whatsappFrom : env.twilio.smsFrom;
    const recipient = channel === 'whatsapp' ? formatWhatsAppRecipient(to) : to;
    if (!from) {
      return {
        channel,
        status: 'skipped-no-sender',
        recipient,
        sidOrDetail: `Missing sender number for ${channel}`,
        sentAt: new Date(),
      };
    }

    const msg = await client.messages.create({ from, to: recipient, body });
    return {
      channel,
      status: 'sent',
      recipient,
      sidOrDetail: msg.sid,
      sentAt: new Date(),
    };
  } catch (err) {
    return {
      channel,
      status: 'failed',
      recipient: to,
      sidOrDetail: err.message,
      sentAt: new Date(),
    };
  }
};

const createAndDispatchAlert = async ({
  project,
  activity = null,
  alertType = 'Schedule Deviation',
  severity = 'Warning',
  title,
  message,
  targetRoles = ['Admin', 'Project Manager'],
  recipientUser = null,
  sendWhatsapp = false,
  sendSms = false,
  recipientPhone = '',
}) => {
  const deliveryLog = [
    {
      channel: 'inApp',
      status: 'delivered',
      recipient: targetRoles.join(', '),
      sidOrDetail: 'Stored in MongoDB alerts collection',
      sentAt: new Date(),
    },
  ];

  let targetPhone = recipientPhone || env.twilio.defaultAlertTo;
  if (!targetPhone && recipientUser) {
    const userDoc = await User.findById(recipientUser).select('phone');
    targetPhone = userDoc?.phone || '';
  }

  const formattedBody = `[InfraTrack ${severity.toUpperCase()}] ${title}: ${message}`;

  if (sendWhatsapp) {
    const waResult = await sendExternalNotification({
      channel: 'whatsapp',
      to: targetPhone,
      body: formattedBody,
    });
    deliveryLog.push(waResult);
  }

  if (sendSms) {
    const smsResult = await sendExternalNotification({
      channel: 'sms',
      to: targetPhone,
      body: formattedBody,
    });
    deliveryLog.push(smsResult);
  }

  const alert = await Alert.create({
    project: project._id || project,
    activity: activity ? activity._id || activity : null,
    alertType,
    severity,
    title,
    message,
    targetRoles,
    recipientUser,
    notificationChannels: {
      inApp: true,
      whatsapp: sendWhatsapp,
      sms: sendSms,
    },
    deliveryLog,
  });

  return alert;
};

const triggerDeviationAlertIfNeeded = async ({ project, activity }) => {
  if (!activity || activity.scheduleDeviationDays < 5) return null;

  const existingUnread = await Alert.findOne({
    project: project._id,
    activity: activity._id,
    alertType: 'Schedule Deviation',
    status: 'Unread',
  });

  if (existingUnread) return existingUnread;

  const severity = activity.scheduleDeviationDays >= 14 ? 'Critical' : 'High';
  return createAndDispatchAlert({
    project,
    activity,
    alertType: 'Schedule Deviation',
    severity,
    title: `Schedule deviation on ${activity.title}`,
    message: `${activity.title} in ${project.title} is ${activity.scheduleDeviationDays} days behind schedule (${activity.actualProgress}% actual vs ${activity.plannedProgress}% planned).`,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
    sendWhatsapp: severity === 'Critical',
  });
};

const triggerCompletionAlertIfNeeded = async ({ project, activity }) => {
  if (!activity || activity.actualProgress < 100) return null;

  const alertType = activity.isMilestone ? 'Milestone Reached' : 'Activity Completed';
  const existing = await Alert.findOne({
    project: project._id,
    activity: activity._id,
    alertType,
  });

  if (existing) return existing;

  return createAndDispatchAlert({
    project,
    activity,
    alertType,
    severity: 'Info',
    title: activity.isMilestone
      ? `Milestone reached: ${activity.title}`
      : `Activity completed: ${activity.title}`,
    message: `${activity.title} in ${project.title} reached 100% completion. Overall project progress is now ${project.overallProgress}%.`,
    targetRoles: ['Admin', 'Project Manager', 'Site Engineer'],
    recipientUser: project.manager,
    sendWhatsapp: Boolean(activity.isMilestone),
  });
};

module.exports = {
  isTwilioConfigured,
  createAndDispatchAlert,
  triggerDeviationAlertIfNeeded,
  triggerCompletionAlertIfNeeded,
};
