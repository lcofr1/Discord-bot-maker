const { PermissionFlagsBits } = require('discord.js');

function hasMemberPermission(member, permission) {
  if (!member || !member.permissions) return false;
  return member.permissions.has(permission);
}

function canModerateMember(moderator, target, guild) {
  if (!moderator || !target || !guild) {
    return { ok: false, reason: 'تعذر التحقق من بيانات الأعضاء.' };
  }

  if (target.id === moderator.id) {
    return { ok: false, reason: 'لا يمكنك تنفيذ هذا الإجراء على نفسك.' };
  }

  if (target.id === guild.ownerId) {
    return { ok: false, reason: 'لا يمكن تنفيذ هذا الإجراء على مالك السيرفر.' };
  }

  const botMember = guild.members.me;
  if (!botMember) {
    return { ok: false, reason: 'تعذر العثور على بيانات البوت في السيرفر.' };
  }

  if (target.roles.highest.position >= botMember.roles.highest.position) {
    return { ok: false, reason: 'رتبة العضو أعلى من رتبة البوت أو مساوية لها.' };
  }

  if (
    moderator.id !== guild.ownerId &&
    target.roles.highest.position >= moderator.roles.highest.position
  ) {
    return { ok: false, reason: 'رتبة العضو أعلى من رتبتك أو مساوية لها.' };
  }

  return { ok: true };
}

function canModerate(moderator, target, guild) {
  return canModerateMember(moderator, target, guild);
}

module.exports = {
  PermissionFlagsBits,
  hasMemberPermission,
  canModerateMember,
  canModerate
};
