import {
  CANONICAL_CARD_HEIGHT,
  CANONICAL_CARD_WIDTH,
  IdRecord,
  IdTemplate,
  createBox,
} from '../types/idStudio';

function renderBlankDigitalIdFront(): string {
  const c = document.createElement('canvas');
  c.width = CANONICAL_CARD_WIDTH;
  c.height = CANONICAL_CARD_HEIGHT;
  const ctx = c.getContext('2d')!;

  // Soft parchment-to-mint security gradient matching digital ID aesthetic
  const grad = ctx.createLinearGradient(0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);
  grad.addColorStop(0, '#f3f7ee');
  grad.addColorStop(0.5, '#fcfdf9');
  grad.addColorStop(1, '#eaf3ec');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);

  // Subtle guilloche arcs
  ctx.save();
  ctx.strokeStyle = 'rgba(16, 138, 92, 0.08)';
  ctx.lineWidth = 2;
  for (let r = 80; r <= 440; r += 26) {
    ctx.beginPath();
    ctx.arc(690, 390, r, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Flag emblem top-left
  ctx.fillStyle = '#078930';
  ctx.fillRect(46, 32, 92, 18);
  ctx.fillStyle = '#FCDD09';
  ctx.fillRect(46, 50, 92, 18);
  ctx.fillStyle = '#DA121A';
  ctx.fillRect(46, 68, 92, 18);
  ctx.beginPath();
  ctx.arc(92, 59, 14, 0, Math.PI * 2);
  ctx.fillStyle = '#0F47AF';
  ctx.fill();

  // Header title
  ctx.fillStyle = '#0f2942';
  ctx.font = '700 26px "Noto Sans Ethiopic", "Plus Jakarta Sans", sans-serif';
  ctx.fillText('የኢትዮጵያ ዲጂታል መታወቂያ ካርድ', 270, 56);
  ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('Ethiopian Digital ID Card', 288, 94);

  // National ID badge top-right
  ctx.fillStyle = '#1e3a5f';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('ብሔራዊ መታወቂያ', 858, 56);
  ctx.fillText('National ID', 882, 82);

  // Subtle divider line
  ctx.strokeStyle = 'rgba(15, 41, 66, 0.14)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(46, 114);
  ctx.lineTo(1010, 114);
  ctx.stroke();

  // Static Field Labels
  const labels = [
    { y: 162, text: 'ሙሉ ስም | Full Name' },
    { y: 282, text: 'የትውልድ ቀን | Date of Birth' },
    { y: 368, text: 'ፆታ | Sex' },
    { y: 454, text: 'የሚያበቃበት ቀን | Date of Expiry' },
  ];
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Noto Sans Ethiopic", "Plus Jakarta Sans", sans-serif';
  for (const lbl of labels) {
    ctx.fillText(lbl.text, 340, lbl.y);
  }

  // FAN label bottom right
  ctx.fillStyle = '#64748b';
  ctx.font = '600 14px "Plus Jakarta Sans", sans-serif';
  ctx.fillText('FAN', 485, 576);

  // Photo placeholder guides (faint)
  ctx.strokeStyle = 'rgba(100, 116, 139, 0.25)';
  ctx.lineWidth = 1.5;
  ctx.setLineDash([6, 4]);
  ctx.strokeRect(46, 148, 250, 320);
  ctx.strokeRect(865, 515, 76, 94);
  ctx.setLineDash([]);

  return c.toDataURL('image/png');
}

function renderBlankDigitalIdBack(): string {
  const c = document.createElement('canvas');
  c.width = CANONICAL_CARD_WIDTH;
  c.height = CANONICAL_CARD_HEIGHT;
  const ctx = c.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);
  grad.addColorStop(0, '#eef5ee');
  grad.addColorStop(0.55, '#fbfdf9');
  grad.addColorStop(1, '#e8f3ea');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, CANONICAL_CARD_WIDTH, CANONICAL_CARD_HEIGHT);

  // Subtle border frame
  ctx.strokeStyle = 'rgba(15, 41, 66, 0.1)';
  ctx.lineWidth = 2;
  ctx.strokeRect(24, 24, CANONICAL_CARD_WIDTH - 48, CANONICAL_CARD_HEIGHT - 48);

  const labels = [
    { y: 74, text: 'ስልክ | Phone Number' },
    { y: 158, text: 'ዜግነት | Nationality' },
    { y: 242, text: 'አድራሻ | Address' },
    { y: 545, text: 'FIN' },
  ];
  ctx.fillStyle = '#64748b';
  ctx.font = '600 15px "Noto Sans Ethiopic", "Plus Jakarta Sans", sans-serif';
  for (const lbl of labels) {
    ctx.fillText(lbl.text, 48, lbl.y);
  }

  // Disclaimer footer
  ctx.fillStyle = '#475569';
  ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(
    'If found, please return to the nearest National ID office or call 9779.',
    350,
    628
  );

  return c.toDataURL('image/png');
}

function renderSyntheticPortrait(seed: number, bgHue: number): string {
  const c = document.createElement('canvas');
  c.width = 300;
  c.height = 380;
  const ctx = c.getContext('2d')!;

  ctx.fillStyle = `hsl(${bgHue}, 14%, 84%)`;
  ctx.fillRect(0, 0, 300, 380);

  // Shoulders
  ctx.fillStyle = `hsl(${(bgHue + 40) % 360}, 18%, 34%)`;
  ctx.beginPath();
  ctx.ellipse(150, 365, 118, 95, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Collar
  ctx.fillStyle = '#f8fafc';
  ctx.beginPath();
  ctx.moveTo(118, 275);
  ctx.lineTo(150, 322);
  ctx.lineTo(182, 275);
  ctx.closePath();
  ctx.fill();

  // Neck
  const skinLight = 54 + (seed % 14);
  ctx.fillStyle = `hsl(26, 28%, ${skinLight - 6}%)`;
  ctx.fillRect(126, 224, 48, 60);

  // Head
  ctx.fillStyle = `hsl(26, 30%, ${skinLight}%)`;
  ctx.beginPath();
  ctx.ellipse(150, 165, 62, 78, 0, 0, Math.PI * 2);
  ctx.fill();

  // Hair
  ctx.fillStyle = '#1e293b';
  ctx.beginPath();
  ctx.ellipse(150, 112, 65, 42, 0, Math.PI, Math.PI * 2);
  ctx.fill();

  // Eyes & smile
  ctx.fillStyle = '#0f172a';
  ctx.beginPath();
  ctx.arc(126, 160, 5, 0, Math.PI * 2);
  ctx.arc(174, 160, 5, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = '#7c2d12';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.arc(150, 192, 18, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  return c.toDataURL('image/png');
}

export function createSampleIdTemplate(): IdTemplate {
  return {
    id: 'tpl_fayda_sample',
    name: 'Digital ID Template (5-Up A4)',
    frontImage: renderBlankDigitalIdFront(),
    backImage: renderBlankDigitalIdBack(),
    cardCornerRadius: 24,
    updatedAt: new Date().toISOString(),
    boxes: [
      createBox({
        id: 'b_photo_main',
        side: 'front',
        kind: 'image',
        fieldName: 'Member Photo',
        groupName: 'Photos',
        x: 46,
        y: 148,
        width: 250,
        height: 320,
        zIndex: 1,
        imageStyle: {
          objectFit: 'cover',
          borderRadius: 6,
          grayscale: true,
          brightness: 102,
          contrast: 108,
          borderWidth: 0,
          borderColor: '#0f172a',
          backgroundColor: 'transparent',
          opacity: 1,
          rotation: 0,
        },
      }),
      createBox({
        id: 'b_photo_thumb',
        side: 'front',
        kind: 'image',
        fieldName: 'Member Photo',
        groupName: 'Photos',
        x: 865,
        y: 515,
        width: 76,
        height: 94,
        zIndex: 2,
        imageStyle: {
          objectFit: 'cover',
          borderRadius: 4,
          grayscale: true,
          brightness: 102,
          contrast: 108,
          borderWidth: 0,
          borderColor: '#0f172a',
          backgroundColor: 'transparent',
          opacity: 0.92,
          rotation: 0,
        },
      }),
      createBox({
        id: 'b_name_am',
        side: 'front',
        kind: 'text',
        fieldName: 'Full Name (Local)',
        groupName: 'Personal Info',
        placeholder: 'አበበ ከበደ',
        x: 336,
        y: 170,
        width: 480,
        height: 44,
        zIndex: 3,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 27,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_name_en',
        side: 'front',
        kind: 'text',
        fieldName: 'Full Name (English)',
        groupName: 'Personal Info',
        placeholder: 'Abebe Kebede',
        x: 336,
        y: 210,
        width: 480,
        height: 40,
        zIndex: 4,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 25,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_dob',
        side: 'front',
        kind: 'text',
        fieldName: 'Date of Birth',
        groupName: 'Dates & IDs',
        placeholder: '1994/05/12 | 2002/01/20',
        x: 336,
        y: 292,
        width: 460,
        height: 42,
        zIndex: 5,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 23,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_sex',
        side: 'front',
        kind: 'text',
        fieldName: 'Sex',
        groupName: 'Personal Info',
        placeholder: 'ወንድ | Male',
        x: 336,
        y: 378,
        width: 340,
        height: 40,
        zIndex: 6,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 23,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_expiry',
        side: 'front',
        kind: 'text',
        fieldName: 'Date of Expiry',
        groupName: 'Dates & IDs',
        placeholder: '2026/Feb/15 | 2034/02/15',
        x: 336,
        y: 464,
        width: 460,
        height: 40,
        zIndex: 7,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 23,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_fan_text',
        side: 'front',
        kind: 'text',
        fieldName: 'FAN Number',
        groupName: 'Dates & IDs',
        placeholder: '4128 9053 2714 6802',
        x: 525,
        y: 518,
        width: 300,
        height: 36,
        zIndex: 8,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: 20,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_fan_barcode',
        side: 'front',
        kind: 'barcode',
        fieldName: 'FAN Number',
        groupName: 'Dates & IDs',
        placeholder: '4128905327146802',
        x: 525,
        y: 556,
        width: 280,
        height: 52,
        zIndex: 9,
      }),
      createBox({
        id: 'b_issue_vertical',
        side: 'front',
        kind: 'text',
        fieldName: 'Issue Date',
        groupName: 'Dates & IDs',
        placeholder: 'Issue: 2026/02/15',
        x: 912,
        y: 260,
        width: 210,
        height: 36,
        zIndex: 10,
        textStyle: {
          ...createBox({ side: 'front', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 16,
          fontWeight: 600,
          color: '#334155',
          rotation: -90,
          textAlign: 'center',
        },
      }),
      // BACK FIELDS
      createBox({
        id: 'b_phone',
        side: 'back',
        kind: 'text',
        fieldName: 'Phone Number',
        groupName: 'Address',
        placeholder: '+251 911 234 567',
        x: 44,
        y: 84,
        width: 420,
        height: 44,
        zIndex: 11,
        textStyle: {
          ...createBox({ side: 'back', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 25,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_nationality',
        side: 'back',
        kind: 'text',
        fieldName: 'Nationality',
        groupName: 'Personal Info',
        placeholder: 'ኢትዮጵያዊ | Ethiopian',
        x: 44,
        y: 168,
        width: 420,
        height: 42,
        zIndex: 12,
        textStyle: {
          ...createBox({ side: 'back', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 23,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_address',
        side: 'back',
        kind: 'text',
        fieldName: 'Address',
        groupName: 'Address',
        placeholder: 'አዲስ አበባ / Addis Ababa\nቦሌ ክፍለ ከተማ / Bole Sub-City\nወረዳ 03 / Woreda 03',
        x: 44,
        y: 256,
        width: 450,
        height: 185,
        zIndex: 13,
        textStyle: {
          ...createBox({ side: 'back', kind: 'text', fieldName: 'x' }).textStyle,
          fontSize: 21,
          fontWeight: 700,
          lineHeight: 1.45,
          verticalAlign: 'top',
          multiline: true,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_fin',
        side: 'back',
        kind: 'text',
        fieldName: 'FIN',
        groupName: 'Dates & IDs',
        placeholder: '7823-4910-6532',
        x: 115,
        y: 522,
        width: 340,
        height: 40,
        zIndex: 14,
        textStyle: {
          ...createBox({ side: 'back', kind: 'text', fieldName: 'x' }).textStyle,
          fontFamily: '"JetBrains Mono", monospace',
          fontSize: 24,
          fontWeight: 700,
          color: '#0f172a',
        },
      }),
      createBox({
        id: 'b_qr',
        side: 'back',
        kind: 'qrcode',
        fieldName: 'QR Payload',
        groupName: 'Dates & IDs',
        placeholder: 'FAYDA:782349106532',
        x: 540,
        y: 62,
        width: 470,
        height: 470,
        zIndex: 15,
      }),
    ],
  };
}

export function createBlankTemplate(): IdTemplate {
  return {
    id: `tpl_${Date.now()}`,
    name: 'Untitled ID Template',
    frontImage: null,
    backImage: null,
    cardCornerRadius: 24,
    boxes: [],
    updatedAt: new Date().toISOString(),
  };
}

export function createEmptyRecords(count = 5): IdRecord[] {
  return Array.from({ length: count }, (_, idx) => ({
    id: `card_${idx + 1}`,
    label: `ID Card 0${idx + 1}`,
    values: {},
  }));
}

export function createSampleBatchRecords(): IdRecord[] {
  const people = [
    {
      am: 'ሰላም ታደሰ ወልዴ',
      en: 'Selam Tadesse Wolde',
      dob: '1978/06/24 | 1986/03/03',
      sex: 'ሴት | Female',
      exp: '2026/Feb/15 | 2034/02/15',
      fan: '4920 8314 6205 1947',
      phone: '+251 912 345 678',
      addr: 'አዲስ አበባ / Addis Ababa\nየካ ክፍለ ከተማ / Yeka\nወረዳ 08 / Woreda 08',
      fin: '3042-8195-6421',
      hue: 155,
    },
    {
      am: 'ዳዊት በቀለ ገብሬ',
      en: 'Dawit Bekele Gebre',
      dob: '1991/02/18 | 1998/10/28',
      sex: 'ወንድ | Male',
      exp: '2026/Feb/15 | 2034/02/15',
      fan: '5831 2049 7732 8104',
      phone: '+251 923 456 789',
      addr: 'አዲስ አበባ / Addis Ababa\nቦሌ ክፍለ ከተማ / Bole\nወረዳ 03 / Woreda 03',
      fin: '6194-2058-7312',
      hue: 210,
    },
    {
      am: 'ሚካኤል ሃይሌ ብርሃኑ',
      en: 'Michael Haile Birhanu',
      dob: '1988/11/09 | 1996/07/16',
      sex: 'ወንድ | Male',
      exp: '2026/Feb/15 | 2034/02/15',
      fan: '7402 6198 3310 5528',
      phone: '+251 934 567 890',
      addr: 'አዲስ አበባ / Addis Ababa\nንፋስ ስልክ / Nifas Silk\nወረዳ 05 / Woreda 05',
      fin: '9513-4820-1647',
      hue: 185,
    },
    {
      am: 'ሳሙኤል ገዛኸኝ ታፈሰ',
      en: 'Samuel Gezahegn Tafesse',
      dob: '1993/04/05 | 2000/12/14',
      sex: 'ወንድ | Male',
      exp: '2026/Feb/15 | 2034/02/15',
      fan: '6284 9103 4472 3091',
      phone: '+251 945 678 901',
      addr: 'አዲስ አበባ / Addis Ababa\nልደታ ክፍለ ከተማ / Lideta\nወረዳ 02 / Woreda 02',
      fin: '4820-9317-5064',
      hue: 140,
    },
    {
      am: 'ሜሮን ተስፋዬ አለሙ',
      en: 'Meron Tesfaye Alemu',
      dob: '1996/08/21 | 2004/05/01',
      sex: 'ሴት | Female',
      exp: '2026/Feb/15 | 2034/02/15',
      fan: '8319 4720 6615 2940',
      phone: '+251 956 789 012',
      addr: 'አዲስ አበባ / Addis Ababa\nአራዳ ክፍለ ከተማ / Arada\nወረዳ 06 / Woreda 06',
      fin: '7192-0485-3391',
      hue: 230,
    },
  ];

  return people.map((p, idx) => ({
    id: `card_${idx + 1}`,
    label: `ID Card 0${idx + 1}`,
    values: {
      'Member Photo': renderSyntheticPortrait(idx * 3 + 1, p.hue),
      'Full Name (Local)': p.am,
      'Full Name (English)': p.en,
      'Date of Birth': p.dob,
      Sex: p.sex,
      'Date of Expiry': p.exp,
      'FAN Number': p.fan,
      'Issue Date': '2026/02/15',
      'Phone Number': p.phone,
      Nationality: 'ኢትዮጵያዊ | Ethiopian',
      Address: p.addr,
      FIN: p.fin,
      'QR Payload': `ID:${p.en}|FIN:${p.fin}|FAN:${p.fan.replace(/\s+/g, '')}`,
    },
  }));
}
