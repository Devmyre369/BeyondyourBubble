
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import BackButton from '../../../components/navigation/BackButton'
import '../information.css'

type InformationSection = {
  title: string
  paragraphs?: string[]
  bullets?: string[]
}

function InformationDocument({
  eyebrow,
  title,
  lead,
  sections,
  children,
}: {
  eyebrow: string
  title: string
  lead: string
  sections: InformationSection[]
  children?: ReactNode
}) {
  const { isAuthenticated } = useAuth()

  return (
    <article className="information-page">
      <header className="information-hero">
        <div className="information-heading-row">
          <BackButton
            fallbackTo={isAuthenticated ? '/home' : '/'}
            className="information-back-button"
          />
          <div className="information-heading-copy">
            <span className="information-eyebrow">{eyebrow}</span>
            <h1 className="information-title">{title}</h1>
          </div>
        </div>
        <p className="information-lead">{lead}</p>
      </header>

      <div className="information-content">
        {sections.map((section) => (
          <section className="information-section" key={section.title}>
            <h2>{section.title}</h2>

            {section.paragraphs?.map((paragraph) => (
              <p key={paragraph}>{paragraph}</p>
            ))}

            {section.bullets && (
              <ul>
                {section.bullets.map((bullet) => (
                  <li key={bullet}>{bullet}</li>
                ))}
              </ul>
            )}
          </section>
        ))}

        {children}
      </div>
    </article>
  )
}

export function CommunityGuidelinesPage() {
  return (
    <InformationDocument
      eyebrow="Community"
      title="Make room for every world."
      lead="BYB brings people together through events, clubs, Vibes, and Moments. These guidelines help keep that space welcoming and useful for everyone."
      sections={[
        {
          title: 'Treat people with respect',
          paragraphs: [
            'Speak to people as people. Disagreement is part of a healthy community; personal attacks and intimidation are not.',
          ],
          bullets: [
            'Do not harass, threaten, bully, or target someone because of who they are.',
            'Respect boundaries when someone declines a conversation, invitation, or connection.',
            'Do not publish another person’s private information or images without permission.',
          ],
        },
        {
          title: 'Share honestly and safely',
          paragraphs: [
            'Keep profiles, Vibes, Moments, clubs, and event listings authentic and relevant to the people who will see them.',
          ],
          bullets: [
            'Do not impersonate people or organisations.',
            'Do not post scams, deceptive promotions, or content intended to mislead.',
            'Only share photos, writing, and other material that you have the right to share.',
          ],
        },
        {
          title: 'Help events feel trustworthy',
          paragraphs: [
            'Give people clear and accurate event details. Do not use an event or club to promote illegal activity, unsafe conduct, or a false identity.',
          ],
        },
        {
          title: 'When content crosses a line',
          paragraphs: [
            'Step away from an interaction that feels unsafe. For immediate danger, contact local emergency services. For platform concerns, visit Safety & Reporting or Contact and include the relevant profile, club, or event details.',
          ],
        },
      ]}
    />
  )
}

export function SafetyPage() {
  return (
    <InformationDocument
      eyebrow="Safety & Reporting"
      title="Your safety comes first."
      lead="BYB helps people discover experiences and meet through communities. Use good judgment online and when you meet in person."
      sections={[
        {
          title: 'Before you meet',
          bullets: [
            'Read the event details and check who is organising it.',
            'Choose a public, familiar meeting place when you can, and arrange your own transport.',
            'Tell someone you trust where you are going and when you expect to be back.',
            'Keep passwords, financial details, identity documents, and private contact information to yourself.',
          ],
        },
        {
          title: 'During an event',
          paragraphs: [
            'You can leave any interaction or event that makes you uncomfortable. Follow venue guidance, respect other attendees’ boundaries, and avoid sharing photos of others without their consent.',
          ],
        },
        {
          title: 'Report a concern',
          paragraphs: [
            'If you see harassment, impersonation, unsafe event information, or another possible guideline violation, note the profile name and the link to the content. Contact BYB through the Contact page with a concise description. Share only information needed to investigate.',
          ],
        },
        {
          title: 'If someone is in immediate danger',
          paragraphs: [
            'Contact local emergency services or venue staff first. BYB is not an emergency response service and may not be able to respond in real time.',
          ],
        },
      ]}
    />
  )
}

export function HelpPage() {
  return (
    <InformationDocument
      eyebrow="Help & Support"
      title="A little help goes a long way."
      lead="Find a starting point for common BYB questions."
      sections={[
        {
          title: 'Your account and profile',
          paragraphs: [
            'Keep your sign-in details private. Use Settings to review available account, privacy, notification, and appearance options. If you cannot access your account, include the username you used and describe what happens when you try to sign in.',
          ],
        },
        {
          title: 'Events and clubs',
          paragraphs: [
            'Event information is provided by its organiser and may change. Check the event page for current details and use the club page to learn about its community. For event-specific questions, contact the organiser using the details they provide.',
          ],
        },
        {
          title: 'Posts and connections',
          paragraphs: [
            'Vibes and Moments are shared by community members. Your profile visibility and the privacy settings available in BYB affect who can see parts of your profile. Review your settings before sharing information you want to keep private.',
          ],
        },
        {
          title: 'Still need a hand?',
          paragraphs: [
            'Visit Contact and include the page or feature involved, what you expected to happen, and what happened instead. Please do not send passwords, authentication codes, or payment details.',
          ],
        },
      ]}
    >
      <p className="information-inline-link">
        <Link to="/contact">Go to Contact</Link>
      </p>
    </InformationDocument>
  )
}

export function TermsPage() {
  return (
    <InformationDocument
      eyebrow="Legal"
      title="Terms of Service"
      lead="These terms describe the basic rules for using Beyond Your Bubble (BYB). By using BYB, you agree to follow them."
      sections={[
        {
          title: 'Using BYB',
          paragraphs: [
            'BYB provides tools to create a social identity around events, clubs, connections, Vibes, and Moments. You are responsible for the activity on your account and for keeping your sign-in credentials secure. Provide accurate information and update it when it changes.',
          ],
        },
        {
          title: 'Your content',
          paragraphs: [
            'You keep ownership of content you create. You give BYB permission to host, store, display, and distribute that content as needed to operate the features you choose to use. This permission ends when the content is removed, except where copies must remain for technical, safety, or legal reasons. Make sure you have permission to share content involving other people.',
          ],
        },
        {
          title: 'Community and prohibited use',
          paragraphs: [
            'Follow the Community Guidelines and applicable law. Do not use BYB to harm or deceive people, invade privacy, distribute unlawful content, interfere with the service, or access another person’s account.',
          ],
        },
        {
          title: 'Events and third-party activity',
          paragraphs: [
            'Event and club details may be submitted by organisers and members. Check important information with the organiser before making plans. BYB does not control the conduct, venue, or services of independent organisers and attendees.',
          ],
        },
        {
          title: 'Changes and account access',
          paragraphs: [
            'Features may change as BYB develops. We may restrict access to content or accounts when needed to protect the community, enforce these terms, or comply with law. You can stop using BYB at any time and use available account controls to manage your information.',
          ],
        },
        {
          title: 'Questions',
          paragraphs: [
            'For questions about these terms, visit Contact.',
          ],
        },
      ]}
    />
  )
}

export function PrivacyPage() {
  return (
    <InformationDocument
      eyebrow="Legal"
      title="Privacy Policy"
      lead="This page explains the information BYB uses to provide your social identity and community features. Share thoughtfully and choose the profile visibility that fits you."
      sections={[
        {
          title: 'Information you provide',
          paragraphs: [
            'BYB processes account details such as your username and email address, and profile information you choose to add. Depending on your profile, this may include a bio, city, education or work details, interests, skills, profile images, and links. BYB also stores content and activity you create, such as Vibes, Moments, comments, event listings, club participation, and connections.',
          ],
        },
        {
          title: 'How BYB uses information',
          bullets: [
            'To create and secure accounts and provide the features you request.',
            'To show profiles, content, events, clubs, and connections according to the visibility and access settings available in BYB.',
            'To operate moderation, respond to support requests, and protect the community and service.',
            'To remember preferences such as theme and certain recent searches on your device.',
          ],
        },
        {
          title: 'What other people can see',
          paragraphs: [
            'Information you publish may be visible to other members or the public, depending on the feature and your settings. Review profile visibility and the audience for a post before sharing. Do not include private information in public content.',
          ],
        },
        {
          title: 'Storage and security',
          paragraphs: [
            'BYB uses technical and organisational measures intended to protect account and platform information. No online service can guarantee absolute security. The web app stores authentication and preference data in browser storage to keep the service working between visits.',
          ],
        },
        {
          title: 'Your choices and requests',
          paragraphs: [
            'Use the settings and profile controls available in BYB to update information, change visibility, or manage preferences. For a privacy question or request that the available controls do not cover, use Contact. Some records may need to be retained for security, service operation, or legal reasons.',
          ],
        },
        {
          title: 'Policy updates',
          paragraphs: [
            'We may update this policy as BYB features change. The current version will be available on this page.',
          ],
        },
      ]}
    />
  )
}

export function CookiesPage() {
  return (
    <InformationDocument
      eyebrow="Legal"
      title="Cookie & Browser Storage Policy"
      lead="BYB uses browser storage to keep core web features working and remember choices you make."
      sections={[
        {
          title: 'What the web app stores',
          bullets: [
            'Local storage is used for sign-in tokens and account state so you can stay signed in.',
            'Your selected theme is saved so BYB can reopen in the appearance you chose.',
            'Recent search terms may be saved on your device to make repeat searches easier.',
            'Session storage is used for temporary in-session navigation and page state.',
          ],
        },
        {
          title: 'Cookies',
          paragraphs: [
            'The current BYB web client relies primarily on browser storage for sign-in and preferences. The hosting or security infrastructure may use essential cookies where needed to deliver or protect the service. BYB does not use advertising cookies in the application code.',
          ],
        },
        {
          title: 'Managing browser storage',
          paragraphs: [
            'You can clear site data through your browser settings. Clearing it may sign you out, reset your theme, or remove locally saved search and navigation state. You can also use BYB settings to change preferences where those controls are available.',
          ],
        },
      ]}
    />
  )
}

type TeamMember = {
  name: string
  designation: string
  photo: string
  github?: string
  linkedin: string
  email: string
}

const bybTeam: TeamMember[] = [
  {
    name: 'Dev Kumar',
    designation: 'Troubleshooter',
    photo: '/images/founders/dev-kumar.webp',
    github: 'https://github.com/Devmyre369',
    linkedin: 'https://www.linkedin.com/in/dev-kumar369/',
    email: 'devvkumar999@gmail.com',
  },
  {
    name: 'Abdullah Hasan',
    designation: 'Data Analyst',
    photo: '/images/founders/abdullah-hasan.webp',
    github: 'https://github.com/abd811250-max',
    linkedin: 'https://www.linkedin.com/in/abdullah-hasan-5a664a28a/',
    email: 'abd811250@gmail.com',
  },
  {
    name: 'Aviral Tiwari',
    designation: 'Game Developer',
    photo: '/images/founders/aviral-tiwari.webp',
    linkedin: 'https://www.linkedin.com/in/aviral-tiwari-8763593a8/',
    email: 'aviraltiwari12516@gmail.com',
  },
  {
    name: 'Krishna Gautam',
    designation: 'AI Engineer',
    photo: '/images/founders/krishna-gautam.webp',
    github: 'https://github.com/krishna-2305',
    linkedin: 'https://www.linkedin.com/in/krishna-gautam-51162a416/',
    email: 'krishnagautam2305@gmail.com',
  },
]

function TeamSocialIcon({
  type,
}: {
  type: 'github' | 'linkedin' | 'email'
}) {
  if (type === 'github') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.53v-2.06c-3.1.68-3.76-1.32-3.76-1.32-.5-1.29-1.24-1.63-1.24-1.63-1.02-.7.08-.69.08-.69 1.13.08 1.72 1.16 1.72 1.16 1 .1.77 2.26 3.2 1.6.1-.73.4-1.23.7-1.51-2.47-.28-5.07-1.24-5.07-5.5 0-1.22.44-2.21 1.16-2.99-.12-.28-.5-1.42.11-2.95 0 0 .95-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.1-1.43 3.05-1.14 3.05-1.14.61 1.53.23 2.67.11 2.95.72.78 1.16 1.77 1.16 2.99 0 4.27-2.6 5.22-5.08 5.5.4.35.75 1.03.75 2.08V22c0 .29.2.64.77.53A11.1 11.1 0 0 0 12 .9Z"
        />
      </svg>
    )
  }

  if (type === 'linkedin') {
    return (
      <svg viewBox="0 0 24 24" aria-hidden="true">
        <path
          fill="currentColor"
          d="M20.45 2H3.55C2.69 2 2 2.68 2 3.52v16.96c0 .84.69 1.52 1.55 1.52h16.9c.86 0 1.55-.68 1.55-1.52V3.52c0-.84-.69-1.52-1.55-1.52ZM7.93 18.45H4.96V9h2.97v9.45ZM6.44 7.71a1.72 1.72 0 1 1 0-3.44 1.72 1.72 0 0 1 0 3.44Zm12.01 10.74h-2.96v-4.6c0-1.1-.02-2.52-1.54-2.52-1.54 0-1.78 1.2-1.78 2.44v4.68H9.21V9h2.84v1.29h.04c.4-.75 1.36-1.54 2.8-1.54 3 0 3.56 1.97 3.56 4.54v5.16Z"
        />
      </svg>
    )
  }

  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="currentColor"
        d="M20 4H4a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V6a2 2 0 0 0-2-2Zm-.4 3-7.6 5.3L4.4 7h15.2ZM4 18V8.5l8 5.5 8-5.5V18H4Z"
      />
    </svg>
  )
}

export function ContactPage() {
  return (
    <InformationDocument
      eyebrow="Contact"
      title="Reach the people behind BYB."
      lead="Have a question, an idea, or an opportunity? We welcome meaningful conversations that help make Beyond Your Bubble better."
      sections={[
        {
          title: 'BYB Support',
          paragraphs: [
            'Need help with your account, profile, Vibes, Moments, Clubs, or Events? Our support channel is the right place to start.',
            'When reaching out, describe the issue clearly and include the relevant page or feature. Never share your password, authentication codes, or sensitive account information.',
          ],
        },
        {
          title: "The Founders' Suite",
          paragraphs: [
            'Beyond Your Bubble is built around a simple belief: your identity should extend beyond the boundaries of your everyday environment.',
            'The Founders’ Suite represents the people driving that vision forward — shaping the product, building its technology, and creating opportunities for communities to connect through shared experiences.',
            'For strategic partnerships, institutional and campus collaborations, business proposals, product ideas, or matters that require founder-level attention, this is your point of connection with the founding team.',
            'We value thoughtful conversations, ambitious ideas, and opportunities to build something meaningful together.',
          ],
        },
        {
          title: 'What can you reach out about?',
          bullets: [
            'Strategic partnerships and collaborations.',
            'College, university, and institutional associations.',
            'Community-building and event partnerships.',
            'Business proposals and growth opportunities.',
            'Product feedback, ideas, and founder-level enquiries.',
          ],
        },
      ]}
    >
      <section
        className="information-section"
        aria-labelledby="byb-team-title"
      >
        <h2 id="byb-team-title">Meet the BYB Team</h2>
        <p>
          The people working behind the scenes to build Beyond Your Bubble.
        </p>

        <div className="byb-team-grid">
          {bybTeam.map((member) => (
            <article className="byb-team-card" key={member.name}>
              <img
                className="byb-team-photo"
                src={member.photo}
                alt={`${member.name}, ${member.designation} at BYB`}
                loading="lazy"
              />

              <div className="byb-team-details">
                <h3>{member.name}</h3>
                <p className="byb-team-designation">
                  {member.designation}
                </p>

                <div className="byb-team-socials">
                  {member.github ? (
                    <a
                      href={member.github}
                      target="_blank"
                      rel="noopener noreferrer"
                      aria-label={`${member.name} on GitHub`}
                      title="GitHub"
                    >
                      <TeamSocialIcon type="github" />
                    </a>
                  ) : (
                    <span
                      className="byb-team-social-disabled"
                      aria-label="GitHub profile not available yet"
                      title="GitHub profile not available yet"
                    >
                      <TeamSocialIcon type="github" />
                    </span>
                  )}

                  <a
                    href={member.linkedin}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={`${member.name} on LinkedIn`}
                    title="LinkedIn"
                  >
                    <TeamSocialIcon type="linkedin" />
                  </a>

                  <a
                    href={`mailto:${member.email}`}
                    aria-label={`Email ${member.name}`}
                    title="Email"
                  >
                    <TeamSocialIcon type="email" />
                  </a>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section
        className="information-section"
        aria-labelledby="contact-details-title"
      >
        <h2 id="contact-details-title">Continue the conversation</h2>
        <p>
          For general questions and platform assistance, visit our Help &amp;
          Support page. For other enquiries, include enough context to help us
          understand your purpose.
        </p>
        <p className="information-inline-link">
          <Link to="/help">Visit Help &amp; Support</Link>
        </p>
      </section>
    </InformationDocument>
  )
}
