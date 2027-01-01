
import { Link } from 'react-router-dom'
import { useAuth } from '../../../context/AuthContext'
import BackButton from '../../../components/navigation/BackButton'

import '../information.css'

export default function AboutPage() {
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
            <span className="information-eyebrow">About BYB</span>
            <h1 className="information-title">
              Your identity, beyond the bubble.
            </h1>
          </div>
        </div>
        <p className="information-lead">
          Beyond Your Bubble is an event-driven social platform where
          real-world experiences, communities, and personal expression
          come together to shape your social identity.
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
          <h2>Social identity is more than a feed.</h2>
          <p>
            Much of social media revolves around what people post.
            But there is more to a person than their content. Their
            interests, experiences, communities, connections, and
            participation are equally important parts of who they are.
          </p>
          <p>
            BYB is built around a different approach to social networking.
            We put events and communities at the centre, while giving
            people meaningful ways to express themselves and connect
            with others.
          </p>
        </section>

        <section className="information-section">
          <h2>One platform. Four connected experiences.</h2>
          <p>
            BYB brings together four core elements that work alongside
            each other to create a more complete social experience.
          </p>

          <div className="information-card-grid">
            <div className="information-card">
              <h3>Events</h3>
              <p>
                Discover what's happening around you, explore upcoming
                experiences, and find opportunities to participate in
                the world beyond your screen.
              </p>
            </div>

            <div className="information-card">
              <h3>Clubs</h3>
              <p>
                Discover communities built around shared interests,
                connect with their members, and take part in the
                activities and events they organise.
              </p>
            </div>

            <div className="information-card">
              <h3>Vibes</h3>
              <p>
                Express your thoughts, opinions, perspectives, and
                firsthand experiences through text. Share what you
                think, in your own words.
              </p>
            </div>

            <div className="information-card">
              <h3>Moments</h3>
              <p>
                Capture and share authentic photos from your life.
                Give people a glimpse of the experiences, places,
                and moments that make up your world.
              </p>
            </div>
          </div>
        </section>

        <section className="information-section">
          <h2>Your participation becomes part of your story.</h2>
          <p>
            Finding an event, joining a club, connecting with people,
            attending experiences, and sharing your perspective are
            different ways to take part in the BYB ecosystem.
          </p>
          <p>
            Your profile brings these dimensions together. It is a
            representation of your interests, connections, communities,
            expression, and participation—not simply a collection
            of posts.
          </p>

          <div className="information-callout">
            <p>
              We believe your social identity should reflect more than
              what you publish. It should also reflect what you discover,
              experience, and become part of.
            </p>
          </div>
        </section>

        <section className="information-section">
          <h2>Go beyond your bubble.</h2>
          <p>
            Familiar circles are comfortable, but there is a bigger
            world beyond them. New people, different perspectives,
            unexpected interests, and experiences are waiting to
            be discovered.
          </p>
          <p>
            BYB encourages you to explore beyond your usual circles
            and build connections through shared interests and
            real-world participation.
          </p>
        </section>

        <section className="information-section">
          <h2>There's more to you than what you post.</h2>
          <p>
            Discover experiences. Find communities. Meet people.
            Share your perspective. Build a social identity that
            represents more of who you are.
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
