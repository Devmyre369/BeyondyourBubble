import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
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
  return (
    <article className="information-page">
      <header className="information-hero">
        <span className="information-eyebrow">{eyebrow}</span>
        <h1 className="information-title">{title}</h1>
        <p className="information-lead">{lead}</p>
      </header>
      <div className="information-content">
        {sections.map((section) => (
          <section className="information-section" key={section.title}>
            <h2>{section.title}</h2>
            {section.paragraphs?.map((paragraph) => <p key={paragraph}>{paragraph}</p>)}
            {section.bullets && (
              <ul>
                {section.bullets.map((bullet) => <li key={bullet}>{bullet}</li>)}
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
          paragraphs: ['Speak to people as people. Disagreement is part of a healthy community; personal attacks and intimidation are not.'],
          bullets: ['Do not harass, threaten, bully, or target someone because of who they are.', 'Respect boundaries when someone declines a conversation, invitation, or connection.', 'Do not publish another person’s private information or images without permission.'],
        },
        {
          title: 'Share honestly and safely',
          paragraphs: ['Keep profiles, Vibes, Moments, clubs, and event listings authentic and relevant to the people who will see them.'],
          bullets: ['Do not impersonate people or organisations.', 'Do not post scams, deceptive promotions, or content intended to mislead.', 'Only share photos, writing, and other material that you have the right to share.'],
        },
        {
          title: 'Help events feel trustworthy',
          paragraphs: ['Give people clear and accurate event details. Do not use an event or club to promote illegal activity, unsafe conduct, or a false identity.'],
        },
        {
          title: 'When content crosses a line',
          paragraphs: ['Step away from an interaction that feels unsafe. For immediate danger, contact local emergency services. For platform concerns, visit Safety & Reporting or Contact and include the relevant profile, club, or event details.'],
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
          bullets: ['Read the event details and check who is organising it.', 'Choose a public, familiar meeting place when you can, and arrange your own transport.', 'Tell someone you trust where you are going and when you expect to be back.', 'Keep passwords, financial details, identity documents, and private contact information to yourself.'],
        },
        {
          title: 'During an event',
          paragraphs: ['You can leave any interaction or event that makes you uncomfortable. Follow venue guidance, respect other attendees’ boundaries, and avoid sharing photos of others without their consent.'],
        },
        {
          title: 'Report a concern',
          paragraphs: ['If you see harassment, impersonation, unsafe event information, or another possible guideline violation, note the profile name and the link to the content. Contact BYB through the Contact page with a concise description. Share only information needed to investigate.'],
        },
        {
          title: 'If someone is in immediate danger',
          paragraphs: ['Contact local emergency services or venue staff first. BYB is not an emergency response service and may not be able to respond in real time.'],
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
          paragraphs: ['Keep your sign-in details private. Use Settings to review available account, privacy, notification, and appearance options. If you cannot access your account, include the username you used and describe what happens when you try to sign in.'],
        },
        {
          title: 'Events and clubs',
          paragraphs: ['Event information is provided by its organiser and may change. Check the event page for current details and use the club page to learn about its community. For event-specific questions, contact the organiser using the details they provide.'],
        },
        {
          title: 'Posts and connections',
          paragraphs: ['Vibes and Moments are shared by community members. Your profile visibility and the privacy settings available in BYB affect who can see parts of your profile. Review your settings before sharing information you want to keep private.'],
        },
        {
          title: 'Still need a hand?',
          paragraphs: ['Visit Contact and include the page or feature involved, what you expected to happen, and what happened instead. Please do not send passwords, authentication codes, or payment details.'],
        },
      ]}
      ><p className="information-inline-link"><Link to="/contact">Go to Contact</Link></p></InformationDocument>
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
          paragraphs: ['BYB provides tools to create a social identity around events, clubs, connections, Vibes, and Moments. You are responsible for the activity on your account and for keeping your sign-in credentials secure. Provide accurate information and update it when it changes.'],
        },
        {
          title: 'Your content',
          paragraphs: ['You keep ownership of content you create. You give BYB permission to host, store, display, and distribute that content as needed to operate the features you choose to use. This permission ends when the content is removed, except where copies must remain for technical, safety, or legal reasons. Make sure you have permission to share content involving other people.'],
        },
        {
          title: 'Community and prohibited use',
          paragraphs: ['Follow the Community Guidelines and applicable law. Do not use BYB to harm or deceive people, invade privacy, distribute unlawful content, interfere with the service, or access another person’s account.'],
        },
        {
          title: 'Events and third-party activity',
          paragraphs: ['Event and club details may be submitted by organisers and members. Check important information with the organiser before making plans. BYB does not control the conduct, venue, or services of independent organisers and attendees.'],
        },
        {
          title: 'Changes and account access',
          paragraphs: ['Features may change as BYB develops. We may restrict access to content or accounts when needed to protect the community, enforce these terms, or comply with law. You can stop using BYB at any time and use available account controls to manage your information.'],
        },
        {
          title: 'Questions',
          paragraphs: ['For questions about these terms, visit Contact.'],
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
          paragraphs: ['BYB processes account details such as your username and email address, and profile information you choose to add. Depending on your profile, this may include a bio, city, education or work details, interests, skills, profile images, and links. BYB also stores content and activity you create, such as Vibes, Moments, comments, event listings, club participation, and connections.'],
        },
        {
          title: 'How BYB uses information',
          bullets: ['To create and secure accounts and provide the features you request.', 'To show profiles, content, events, clubs, and connections according to the visibility and access settings available in BYB.', 'To operate moderation, respond to support requests, and protect the community and service.', 'To remember preferences such as theme and certain recent searches on your device.'],
        },
        {
          title: 'What other people can see',
          paragraphs: ['Information you publish may be visible to other members or the public, depending on the feature and your settings. Review profile visibility and the audience for a post before sharing. Do not include private information in public content.'],
        },
        {
          title: 'Storage and security',
          paragraphs: ['BYB uses technical and organisational measures intended to protect account and platform information. No online service can guarantee absolute security. The web app stores authentication and preference data in browser storage to keep the service working between visits.'],
        },
        {
          title: 'Your choices and requests',
          paragraphs: ['Use the settings and profile controls available in BYB to update information, change visibility, or manage preferences. For a privacy question or request that the available controls do not cover, use Contact. Some records may need to be retained for security, service operation, or legal reasons.'],
        },
        {
          title: 'Policy updates',
          paragraphs: ['We may update this policy as BYB features change. The current version will be available on this page.'],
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
          bullets: ['Local storage is used for sign-in tokens and account state so you can stay signed in.', 'Your selected theme is saved so BYB can reopen in the appearance you chose.', 'Recent search terms may be saved on your device to make repeat searches easier.', 'Session storage is used for temporary in-session navigation and page state.'],
        },
        {
          title: 'Cookies',
          paragraphs: ['The current BYB web client relies primarily on browser storage for sign-in and preferences. The hosting or security infrastructure may use essential cookies where needed to deliver or protect the service. BYB does not use advertising cookies in the application code.'],
        },
        {
          title: 'Managing browser storage',
          paragraphs: ['You can clear site data through your browser settings. Clearing it may sign you out, reset your theme, or remove locally saved search and navigation state. You can also use BYB settings to change preferences where those controls are available.'],
        },
      ]}
    />
  )
}

export function ContactPage() {
  return (
    <InformationDocument
      eyebrow="Contact"
      title="Reach the people behind BYB."
      lead="For account, safety, privacy, or partnership questions, share enough context for the right team to understand your request. Never include your password or authentication codes."
      sections={[
        {
          title: 'BYB support',
          paragraphs: ['Official BYB support contact details will be added in the contact panel below. For now, visit Help & Support for guidance.'],
        },
        {
          title: 'IQTHRON',
          paragraphs: ['IQTHRON is the parent company of Beyond Your Bubble. It provides the company home for BYB and guides its continued product direction.'],
        },
        {
          title: "The Founders' Suite",
          paragraphs: ['Meet the people shaping IQTHRON and the products it builds. Founder profiles and their professional links will appear here.'],
        },
      ]}
    >
      <section className="information-founder-grid" aria-label="Company founders">
        {[0, 1, 2, 3].map((slot) => (
          <article className="information-founder-card" key={slot}>
            <div className="information-founder-avatar" aria-hidden="true" />
            <div className="information-founder-copy">
              <h3 aria-label="Founder name to be added" />
              <p aria-label="Founder role to be added" />
            </div>
            <div className="information-founder-socials" aria-label="Founder profile links">
              <span className="information-social-placeholder" role="img" aria-label="LinkedIn profile link to be added" title="LinkedIn">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.2 3.5a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6ZM3.7 9h3v11h-3V9Zm5.1 0h2.9v1.5h.04c.4-.76 1.38-1.82 3.05-1.82 3.26 0 3.86 2.14 3.86 4.92V20h-3v-5.67c0-1.35-.02-3.08-1.88-3.08-1.89 0-2.18 1.47-2.18 2.98V20h-3V9Z" /></svg>
              </span>
              <span className="information-social-placeholder" role="img" aria-label="GitHub profile link to be added" title="GitHub">
                <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 .9a11.1 11.1 0 0 0-3.51 21.63c.55.1.76-.24.76-.54v-2.08c-3.1.67-3.76-1.32-3.76-1.32-.5-1.28-1.23-1.62-1.23-1.62-1.01-.69.08-.68.08-.68 1.12.08 1.71 1.15 1.71 1.15 1 1.7 2.62 1.21 3.26.93.1-.72.39-1.21.71-1.49-2.48-.28-5.09-1.24-5.09-5.52 0-1.22.44-2.21 1.15-2.99-.12-.28-.5-1.42.11-2.96 0 0 .94-.3 3.05 1.14a10.6 10.6 0 0 1 5.55 0c2.12-1.44 3.05-1.14 3.05-1.14.61 1.54.23 2.68.11 2.96.72.78 1.15 1.77 1.15 2.99 0 4.29-2.62 5.23-5.11 5.51.4.35.76 1.03.76 2.08v3.09c0 .3.2.65.77.54A11.1 11.1 0 0 0 12 .9Z" /></svg>
              </span>
            </div>
          </article>
        ))}
      </section>
      <section className="information-section" aria-labelledby="contact-details-title">
        <h2 id="contact-details-title">Contact details</h2>
        <div className="information-card-grid information-contact-grid">
          <article className="information-card information-contact-card">
            <h3>BYB support</h3>
            <p className="information-contact-slot" aria-label="BYB support contact details to be added" />
          </article>
          <article className="information-card information-contact-card">
            <h3>IQTHRON</h3>
            <p className="information-contact-slot" aria-label="IQTHRON contact details to be added" />
          </article>
        </div>
        <p className="information-inline-link"><Link to="/help">Visit Help &amp; Support</Link></p>
      </section>
    </InformationDocument>
  )
}
