// أمثلة اختصارات سلاش إضافية داخل commands
{
  name: 'mv',
  description: 'اختصار: سحب عضو إلى روم صوتي',
  default_member_permissions: String(PermissionFlagsBits.MoveMembers),
  options: [
    { name: 'user', description: 'العضو المراد سحبه', type: 6, required: true },
    {
      name: 'channel',
      description: 'الروم الصوتي',
      type: 7,
      channel_types: [ChannelType.GuildVoice],
      required: true,
    },
  ],
},
{
  name: 'tm',
  description: 'اختصار: إعطاء تايم أوت لعضو',
  default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
  options: [
    { name: 'user', description: 'العضو', type: 6, required: true },
    { name: 'minutes', description: 'المدة بالدقائق (1 - 40320)', type: 4, min_value: 1, max_value: 40320, required: true },
    { name: 'reason', description: 'السبب', type: 3, required: false },
  ],
},
{
  name: 'utm',
  description: 'اختصار: إلغاء التايم أوت عن عضو',
  default_member_permissions: String(PermissionFlagsBits.ModerateMembers),
  options: [
    { name: 'user', description: 'العضو', type: 6, required: true },
    { name: 'reason', description: 'السبب', type: 3, required: false },
  ],
},
{
  name: 'lk',
  description: 'اختصار: قفل روم كتابي',
  default_member_permissions: String(PermissionFlagsBits.ManageChannels),
  options: [
    {
      name: 'channel',
      description: 'الروم الكتابي (اختياري)',
      type: 7,
      channel_types: [ChannelType.GuildText],
      required: false,
    },
    { name: 'role', description: 'رتبة محددة للقفل (اختياري)', type: 8, required: false },
  ],
},
{
  name: 'ulk',
  description: 'اختصار: إلغاء قفل روم كتابي',
  default_member_permissions: String(PermissionFlagsBits.ManageChannels),
  options: [
    {
      name: 'channel',
      description: 'الروم الكتابي (اختياري)',
      type: 7,
      channel_types: [ChannelType.GuildText],
      required: false,
    },
    { name: 'role', description: 'رتبة محددة لإلغاء القفل (اختياري)', type: 8, required: false },
  ],
},
{
  name: 'b',
  description: 'اختصار: حظر عضو (باند)',
  default_member_permissions: String(PermissionFlagsBits.BanMembers),
  options: [
    { name: 'user', description: 'العضو', type: 6, required: true },
    { name: 'reason', description: 'السبب', type: 3, required: false },
  ],
},
{
  name: 'k',
  description: 'اختصار: طرد عضو',
  default_member_permissions: String(PermissionFlagsBits.KickMembers),
  options: [
    { name: 'user', description: 'العضو', type: 6, required: true },
    { name: 'reason', description: 'السبب', type: 3, required: false },
  ],
},
{
  name: 'clr',
  description: 'اختصار: حذف عدد من الرسائل (1 - 100)',
  default_member_permissions: String(PermissionFlagsBits.ManageMessages),
  options: [
    { name: 'amount', description: 'عدد الرسائل (1 - 100)', type: 4, min_value: 1, max_value: 100, required: true },
  ],
},
    
