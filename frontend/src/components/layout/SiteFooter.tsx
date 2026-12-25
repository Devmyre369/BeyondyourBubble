import { NavLink } from 'react-router-dom'

export default function SiteFooter() {
  return (
    <footer className="byb-site-footer">
      <div className="byb-footer-main">
        <div className="byb-footer-brand">
          <NavLink
            to="/"
            className="byb-footer-logo"
            aria-label="BYB home"
          >
            BYB
          </NavLink>
          <p className="byb-footer-name">Beyond Your Bubble</p>
          <p className="byb-footer-tagline">
            An event-driven social identity.
          </p>
        </div>

        <div className="byb-footer-links">
          <section
            className="byb-footer-group"
            aria-labelledby="footer-explore"
          >
            <h2 id="footer-explore">Explore</h2>
            <NavLink to="/events">Discover Events</NavLink>
            <NavLink to="/clubs">Explore Clubs</NavLink>
            <NavLink to="/about">About BYB</NavLink>
          </section>

          <section
            className="byb-footer-group"
            aria-labelledby="footer-community"
          >
            <h2 id="footer-community">Community</h2>
            <NavLink to="/community-guidelines">
              Community Guidelines
            </NavLink>
            <NavLink to="/safety">Safety &amp; Reporting</NavLink>
            <NavLink to="/help">Help &amp; Support</NavLink>
            <NavLink to="/contact">Contact</NavLink>
          </section>

          <section
            className="byb-footer-group"
            aria-labelledby="footer-legal"
          >
            <h2 id="footer-legal">Legal</h2>
            <NavLink to="/terms">Terms of Service</NavLink>
            <NavLink to="/privacy">Privacy Policy</NavLink>
            <NavLink to="/cookies">Cookie Policy</NavLink>
          </section>
        </div>
      </div>

      <div className="byb-footer-bottom">
        <span>© 2026 Beyond Your Bubble</span>
        <span>A product by IQthron</span>
      </div>
    </footer>
  )
}
