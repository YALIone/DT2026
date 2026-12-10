import bcrypt from 'bcryptjs';
import type { PrismaClient } from '@prisma/client';
import { serializeTags } from './tags';

export const DEMO_EMAIL = 'demo@conf.app';
export const DEMO_PASSWORD = 'password123';

const minutesAgo = (m: number) => new Date(Date.now() - m * 60_000);

/** Today (or tomorrow, if that time has passed) at the given local hour, plus `dayOffset` days. */
function upcoming(hour: number, minute: number, dayOffset = 0): Date {
  const d = new Date();
  d.setHours(hour, minute, 0, 0);
  if (dayOffset === 0 && d.getTime() < Date.now()) d.setDate(d.getDate() + 1);
  d.setDate(d.getDate() + dayOffset);
  return d;
}

const attendees = [
  {
    key: 'demo',
    name: 'Jordan Lee',
    email: DEMO_EMAIL,
    affiliation: 'Security Researcher, Northbridge University',
    bio: 'I build anomaly-based intrusion detection for campus networks and teach a grad course on applied ML for security. Here to find collaborators for an open IDS benchmark.',
    tags: ['Detection', 'Machine Learning', 'Cybersecurity'],
    avatarColor: '#4f46e5',
  },
  {
    key: 'maya',
    name: 'Dr. Maya Chen',
    email: 'maya.chen@conf.app',
    affiliation: 'Associate Professor, Institute for Applied Cryptography',
    bio: 'Post-quantum cryptography and protocol design. Co-organizing the PQ-TLS workshop this year. Happy to talk lattices, KEMs or migration war stories.',
    tags: ['Cryptography', 'Post-Quantum', 'Cybersecurity'],
    avatarColor: '#7c3aed',
  },
  {
    key: 'lukas',
    name: 'Lukas Weber',
    email: 'lukas.weber@conf.app',
    affiliation: 'Data Platform Lead, Streamline Analytics',
    bio: 'Streaming pipelines at petabyte scale: Kafka, Flink, Iceberg. Lately working on feature stores that feed security ML models in near real time.',
    tags: ['Data Engineering', 'Big Data', 'Machine Learning'],
    avatarColor: '#0891b2',
  },
  {
    key: 'priya',
    name: 'Priya Raman',
    email: 'priya.raman@conf.app',
    affiliation: 'Threat Detection Engineer, Sentinel Grid',
    bio: 'Detection-as-code, SIEM tuning and lately LLM-assisted triage. Ask me about reducing alert fatigue without missing the one alert that matters.',
    tags: ['Detection', 'AI Security', 'Machine Learning'],
    avatarColor: '#db2777',
  },
  {
    key: 'tomas',
    name: 'Tomás Alvarez',
    email: 'tomas.alvarez@conf.app',
    affiliation: 'PhD Candidate, Polytechnic University',
    bio: 'Firmware security for industrial IoT and secure boot on tiny microcontrollers. Local to the city, so ask me for food recommendations!',
    tags: ['Embedded Systems', 'Networking', 'Cybersecurity'],
    avatarColor: '#d97706',
  },
  {
    key: 'amara',
    name: 'Amara Okafor',
    email: 'amara.okafor@conf.app',
    affiliation: 'Research Scientist, Open Privacy Lab',
    bio: 'Adversarial ML, model extraction attacks and privacy-preserving training. Currently exploring watermarking for LLM outputs.',
    tags: ['AI Security', 'Cryptography', 'Machine Learning'],
    avatarColor: '#059669',
  },
] as const;

type Key = (typeof attendees)[number]['key'];

export async function seedDatabase(prisma: PrismaClient): Promise<void> {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 12);
  const ids = {} as Record<Key, string>;

  for (const [index, a] of attendees.entries()) {
    const user = await prisma.user.create({
      data: {
        id: `seed-${a.key}`,
        name: a.name,
        email: a.email,
        passwordHash,
        affiliation: a.affiliation,
        bio: a.bio,
        tags: serializeTags([...a.tags]),
        avatarColor: a.avatarColor,
        createdAt: minutesAgo(60 * 24 * 3 - index * 30),
      },
    });
    ids[a.key] = user.id;
  }

  // General conference chat
  const general: Array<[Key, number, string]> = [
    ['tomas', 185, 'Good morning everyone and welcome to the city! The coffee near hall B is much better than the one at registration ☕'],
    ['maya', 178, 'Reminder: the PQ-TLS workshop starts at 11:00 in room 2.14. Bring a laptop if you want to follow the hands-on part.'],
    ['lukas', 160, 'Is anyone recording the data pipelines track? I have a clash with the detection keynote.'],
    ['priya', 154, 'Lukas, the organizers said all keynotes and track sessions will be uploaded by the end of the week.'],
    ['amara', 120, 'That keynote on LLMs for detection was spicy. Curious how many people here actually run LLM triage in production.'],
    ['demo', 112, 'We pilot it for enrichment only, never for closing alerts. Hallucinated context is a real risk. Started a recap thread in Community!'],
    ['priya', 104, 'Same at Sentinel Grid: it summarizes, humans decide. Will add notes to the thread.'],
    ['tomas', 45, 'Dinner tonight in the old town: tapas, 19:30. Sign-up is in the Community tab, a few spots left 🍷'],
    ['lukas', 38, 'And board games tomorrow evening at the hotel bar. Bring your competitive spirit.'],
    ['maya', 12, 'Slides from the PQ workshop are up, link in my Community post. Thanks to everyone who joined!'],
  ];
  await prisma.generalMessage.createMany({
    data: general.map(([who, ago, content]) => ({ senderId: ids[who], content, createdAt: minutesAgo(ago) })),
  });

  // Private messages for the demo account
  const dms: Array<[Key, Key, number, string, boolean]> = [
    ['maya', 'demo', 300, 'Hi Jordan! I saw your talk proposal on encrypted-traffic anomaly detection. Are you around after lunch?', true],
    ['demo', 'maya', 290, 'Hi Maya, yes! I would love your take on what still leaks through TLS 1.3 metadata.', true],
    ['maya', 'demo', 285, 'Great, let us meet at the poster area at 14:00.', true],
    ['maya', 'demo', 20, 'Thanks again for the chat earlier. Here is the paper I mentioned on side channels in hybrid PQ handshakes. Would be great to compare notes with your traffic features.', false],
    ['priya', 'demo', 140, 'Loved your question during the keynote Q&A about evaluation baselines.', true],
    ['demo', 'priya', 135, 'Thanks! I think we really need a shared benchmark for LLM-assisted triage.', true],
    ['priya', 'demo', 30, 'Agreed. I am sketching a proposal for one; want to co-author?', false],
    ['priya', 'demo', 28, 'No pressure, we can talk over dinner tonight if you are going 🙂', false],
    ['lukas', 'demo', 400, 'Hey Jordan, is your IDS dataset available publicly? We would love to test our streaming feature store on it.', true],
    ['demo', 'lukas', 380, 'Part of it is! I will send you the link to the anonymized subset once I am back at my laptop.', true],
  ];
  await prisma.directMessage.createMany({
    data: dms.map(([from, to, ago, content, isRead]) => ({
      senderId: ids[from],
      receiverId: ids[to],
      content,
      isRead,
      createdAt: minutesAgo(ago),
    })),
  });

  // Community posts
  const dinner = await prisma.post.create({
    data: {
      id: 'seed-post-dinner',
      authorId: ids.tomas,
      type: 'MEETUP',
      title: 'Tapas dinner in the old town 🍷',
      content:
        'I know a small family-run tapas bar about 15 minutes walk from the venue. Great food, reasonable prices and they can seat a group if we book. Everyone welcome, especially first-time attendees! We will walk together from the main entrance.',
      eventTime: upcoming(19, 30),
      location: 'Meet at the main venue entrance',
      maxSpots: 8,
      tags: serializeTags(['Food', 'Networking', 'Old Town']),
      createdAt: minutesAgo(240),
    },
  });
  const games = await prisma.post.create({
    data: {
      id: 'seed-post-games',
      authorId: ids.lukas,
      type: 'MEETUP',
      title: 'Board games & craft beer night',
      content:
        'Bringing Codenames, Azul and a very competitive copy of Catan. Non-drinkers welcome too. The lobby bar has great lemonade. Drop in any time after 20:00.',
      eventTime: upcoming(20, 0, 1),
      location: 'Hotel Aurora lobby bar',
      maxSpots: 6,
      tags: serializeTags(['Board Games', 'Social']),
      createdAt: minutesAgo(150),
    },
  });
  const llmRecap = await prisma.post.create({
    data: {
      id: 'seed-post-llmrecap',
      authorId: ids.priya,
      type: 'DISCUSSION',
      title: 'Recap: LLM-assisted intrusion detection, hype vs. reality',
      sessionTitle: 'Keynote: Detection Engineering in the Age of LLMs',
      content:
        'Key takeaways from my notes:\n\n1. LLMs shine at alert summarization and enrichment, much less at deciding true vs. false positives.\n2. The speaker reported a 38% drop in analyst triage time, but only with retrieval over the org\'s own runbooks.\n3. Prompt injection via log fields is a real attack surface: attacker-controlled user agents end up in the prompt.\n\nWhat did you think? Is anyone evaluating this with a proper benchmark?',
      tags: serializeTags(['Detection', 'AI Security', 'Machine Learning']),
      createdAt: minutesAgo(110),
    },
  });
  const pqc = await prisma.post.create({
    data: {
      id: 'seed-post-pqc',
      authorId: ids.maya,
      type: 'DISCUSSION',
      title: 'PQC migration: what is your realistic timeline?',
      sessionTitle: 'Workshop: Migrating to Post-Quantum TLS',
      content:
        'Thanks to everyone who joined the workshop! The slides and lab material are in the shared workshop folder linked from the conference program. I am curious where your organizations stand: inventorying crypto, piloting hybrid key exchange, or still waiting for standards to settle?',
      tags: serializeTags(['Cryptography', 'Post-Quantum', 'Cybersecurity']),
      createdAt: minutesAgo(15),
    },
  });

  const participants: Array<[string, Key, number]> = [
    [dinner.id, 'tomas', 240],
    [dinner.id, 'maya', 200],
    [dinner.id, 'lukas', 170],
    [dinner.id, 'priya', 90],
    [games.id, 'lukas', 150],
    [games.id, 'amara', 100],
    [games.id, 'demo', 60],
  ];
  await prisma.postParticipant.createMany({
    data: participants.map(([postId, who, ago]) => ({ postId, userId: ids[who], createdAt: minutesAgo(ago) })),
  });

  const comments: Array<[string, Key, number, string]> = [
    [dinner.id, 'maya', 199, 'Count me in! Any vegetarian options there?'],
    [dinner.id, 'tomas', 195, 'Plenty: patatas bravas, pimientos de padrón, the best tortilla in town.'],
    [dinner.id, 'priya', 89, 'Joined! I might be 10 minutes late, the detection BoF runs until 19:15.'],
    [games.id, 'amara', 99, 'I will bring Wavelength if there is room on the table!'],
    [games.id, 'demo', 59, 'Signed up. Fair warning: I take Codenames very seriously.'],
    [llmRecap.id, 'demo', 100, 'Great summary. Point 3 is underrated: we found injected instructions in HTTP headers within a week of piloting.'],
    [llmRecap.id, 'amara', 95, 'From the adversarial ML side: any classifier in the loop can be steered. I would love to see red-team results in these evaluations.'],
    [llmRecap.id, 'lukas', 80, 'The retrieval point matters a lot. The data freshness of the runbook index was the bottleneck in our setup, not the model.'],
    [pqc.id, 'demo', 10, 'We are still at the inventory stage. Surprisingly hard to even find every place TLS is terminated.'],
    [pqc.id, 'tomas', 8, 'On embedded devices it is the flash budget: ML-KEM fits, but hybrid certificates are painful on 256 KB parts.'],
  ];
  await prisma.comment.createMany({
    data: comments.map(([postId, who, ago, content]) => ({
      postId,
      authorId: ids[who],
      content,
      createdAt: minutesAgo(ago),
    })),
  });
}

export async function clearDatabase(prisma: PrismaClient): Promise<void> {
  await prisma.$transaction([
    prisma.realtimeEvent.deleteMany(),
    prisma.comment.deleteMany(),
    prisma.postParticipant.deleteMany(),
    prisma.post.deleteMany(),
    prisma.generalMessage.deleteMany(),
    prisma.directMessage.deleteMany(),
    prisma.user.deleteMany(),
  ]);
}
