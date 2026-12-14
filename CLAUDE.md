# Commands
- Test: npm test (Node's built-in runner, no install needed)
- Deploy: npx wrangler deploy. Only when Stu asks; it goes straight to the live site schemes.stuc.dev

# Conventions
- The app is one static file, index.html. No build step, no libraries.
- The `<script id="engine">` block must stay free of DOM access: the tests load it straight out of index.html and run it in Node.
- Feature specs live in SPEC.md; build and review against it.
