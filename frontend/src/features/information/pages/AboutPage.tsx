import { Link } from 'react-router-dom'

import '../information.css'

export default function AboutPage() {
  return (
    <article className="information-page">
      <header className="information-hero">
        <span className="information-eyebrow">About BYB</span>
        <h1 className="information-title">
          Your identity, beyond the bubble.
        </h1>
        <p className="information-lead">
          Beyond Your Bubble is an event-driven social identity built around
          the experiences you take part in, the communities you connect with,
          and the moments you choose to share.
        </p>

        <div className="information-actions">
          <Link to="/signup" className="information-primary-link">
            Join BYB
          </Link>
          <Link to="/login" className="information-link">
            Already a member? Log in
          </Link>
        </div>
      </header>

      <div className="information-content">
        <section className="information-section">
          <h2>Social identity starts with real experiences.</h2>
          <p>
            Social platforms often make the post the centre of the experience.
            BYB takes a different direction: the experiences you participate
            in and the communities around them matter just as much as what you
            share online.
          </p>
          <p>
            Events give people something real to discover and experience
            together. Your activity, connections, Vibes, and Moments contribute
            to a social identity shaped by participation rather than just
            posting.
          </p>
        </section>

        <section className="information-section">
          <h2>What makes BYB different?</h2>

          <div className="information-card-grid">
            <div className="information-card">
              <h3>Events</h3>
              <p>
                Discover experiences, find events worth attending, and keep
                track of the activities that become part of your story.
              </p>
            </div>

            <div className="information-card">
              <h3>Clubs</h3>
              <p>
                Clubs bring people together around shared interests and
                organise the events that give communities a place to connect.
              </p>
            </div>

            <div className="information-card">
              <h3>Vibes</h3>
              <p>
                Vibes are firsthand text-based expressions: thoughts,
                perspectives, and experiences shared in your own words.
              </p>
            </div>

            <div className="information-card">
              <h3>Moments</h3>
              <p>
                Moments are photo-based glimpses of real experiences,
                preserving the things you choose to capture and share.
              </p>
            </div>
          </div>
        </section>

        <section className="information-section">
          <h2>Built around participation.</h2>
          <p>
            BYB connects your social presence with the experiences and
            communities you are part of. Events are not just another category
            in a feed; they are a central part of how people discover,
            participate, and connect.
          </p>
          <div className="information-callout">
            <p>
              The idea is simple: your social identity should reflect more
              than what you publish. It should also reflect what you
              experience, where you participate, and the communities you
              become part of.
            </p>
          </div>
        </section>

        <section className="information-section">
          <h2>Beyond Your Bubble. That's BYB.</h2>
          <p>
            Step outside your usual circles, discover experiences, connect
            with communities, and build a social identity that reflects your
            world beyond the screen.
          </p>
          <div className="information-actions">
            <Link to="/signup" className="information-primary-link">
              Get started
            </Link>
            <Link to="/community-guidelines" className="information-link">
              Read our Community Guidelines
            </Link>
          </div>
        </section>
      </div>
    </article>
  )
}
