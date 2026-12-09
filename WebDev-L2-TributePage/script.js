// Interactions extracted from the Stitch export.

(function () {
      var toggle = document.getElementById('mobile-menu-toggle');
      var drawer = document.getElementById('mobile-menu-drawer');
      if (toggle && drawer) {
        toggle.addEventListener('click', function () {
          var expanded = toggle.getAttribute('aria-expanded') === 'true';
          toggle.setAttribute('aria-expanded', String(!expanded));
          drawer.classList.toggle('hidden');
        });
        var links = drawer.querySelectorAll('.mobile-nav-link');
        links.forEach(function (link) {
          link.addEventListener('click', function () {
            drawer.classList.add('hidden');
            toggle.setAttribute('aria-expanded', 'false');
          });
        });
      }

      var backToTop = document.getElementById('back-to-top');
      if (backToTop) {
        backToTop.addEventListener('click', function () {
          window.scrollTo({ top: 0, behavior: 'smooth' });
        });
      }

      var timelineSection = document.getElementById('timeline');
      var progressBar = document.getElementById('timeline-progress-bar');
      if (timelineSection && progressBar) {
        window.addEventListener('scroll', function () {
          var rect = timelineSection.getBoundingClientRect();
          var total = timelineSection.offsetHeight;
          var scrolled = Math.min(Math.max(-rect.top + window.innerHeight * 0.4, 0), total);
          var pct = total > 0 ? Math.round((scrolled / total) * 100) : 0;
          progressBar.style.height = pct + '%';
        }, { passive: true });
      }

      if ('IntersectionObserver' in window) {
        var sections = document.querySelectorAll('.reveal-section');
        var observer = new IntersectionObserver(function (entries) {
          entries.forEach(function (entry) {
            if (entry.isIntersecting) {
              entry.target.classList.remove('is-pending');
              observer.unobserve(entry.target);
            }
          });
        }, { threshold: 0.08 });

        sections.forEach(function (sec) {
          var rect = sec.getBoundingClientRect();
          if (rect.top > window.innerHeight) {
            sec.classList.add('is-pending');
            observer.observe(sec);
          }
        });
      }
    })();
