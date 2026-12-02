/* CAD Construction — site content starter.
   The company statements and approved homepage wording below come from the supplied
   26 November 2026 requirements document. Photos and projects are SAMPLE content;
   no sample project, number, job, office or contact endpoint is represented as verified.
   Use the Preview Content Editor (/admin) to adjust content for this browser.
*/
window.CAD_DATA = {
  brand: 'CAD Construction',
  tagline: 'Constructing Tomorrow Landmarks.',
  heroTitle: 'Building a Better Tomorrow',
  heroIntro: 'CAD Construction delivers innovative, sustainable and iconic spaces — from visionary designs to world-class execution.',
  servicesIntro: 'From concept to completion, we offer end-to-end construction and development services tailored to your vision.',
  projectsIntro: 'A portfolio of landmark projects across residential, commercial and institutional sectors.',
  aboutHeading: 'Engineering Excellence. Building Trust.',
  aboutIntro: 'With a commitment to quality, innovation and integrity, CAD Construction is a construction and development company in Pakistan.',
  vision: 'To shape a progressive and sustainable built environment that enhances lives and builds stronger communities.',
  stats: [
    { number: '', label: 'Years of Excellence', note: 'Verified figure pending' },
    { number: '', label: 'Projects Delivered', note: 'Verified figure pending' },
    { number: '', label: 'Trusted Partner', note: 'Client confirmation pending' }
  ],
  socials: { linkedin:'', instagram:'', youtube:'' },
  contact: { address:'', phone:'', email:'', hours:'' },
  images: {
    hero: { id:'photo-1487958449943-2429e8be8625', alt:'Contemporary building with geometric white volumes in daylight', position:'center 55%', src:'assets/hero-modern.webp' },
    towers: { id:'photo-1486406146926-c627a92ad1ab', alt:'High-rise architecture photographed from street level', position:'center 52%', src:'assets/sample-commercial.webp' },
    glass: { id:'photo-1497366754035-f200968a6e72', alt:'Light-filled contemporary commercial interior', position:'center 50%', src:'assets/sample-building-detail.webp' },
    garden: { id:'photo-1600585154340-be6161a56a0c', alt:'Contemporary home with a landscaped garden', position:'center 50%', src:'assets/sample-residential.webp' },
    crane: { id:'photo-1504307651254-35680f356dfd', alt:'Illustrative construction site with building works in progress', position:'center 50%', src:'assets/sample-construction.webp' },
    skyline: { id:'photo-1486325212027-8081e485255e', alt:'Urban skyline with modern buildings in warm light', position:'center 50%', src:'assets/hero-building.webp' },
    residence: { id:'photo-1600607687920-4e2a09cf159d', alt:'Contemporary residential architecture and interior spaces', position:'center 50%', src:'assets/sample-villas.webp' },
    museum: { id:'photo-1511818966892-d7d671e672a2', alt:'Sculptural white architectural facade in natural light', position:'center 50%', src:'assets/sample-institutional.webp' },
    library: { id:'photo-1507842217343-583bb7270b66', alt:'Library interior with warm timber surfaces and books', position:'center 50%', src:'assets/sample-institutional.webp' },
    plaza: { id:'photo-1519501025264-65ba15a82390', alt:'Metropolitan architecture at dusk', position:'center 50%', src:'assets/hero-building.webp' },
    office: { id:'photo-1497366811353-6870744d04b2', alt:'Modern collaborative studio workspace', position:'center 50%', src:'assets/sample-commercial.webp' },
    greenery: { id:'photo-1441974231531-c6227db76b6e', alt:'Sunlight in a lush green woodland landscape', position:'center 50%', src:'assets/sample-garden.webp' },
    bridge: { id:'photo-1479839672679-a46483c0e7c8', alt:'Contemporary buildings with a geometric facade', position:'center 50%', src:'assets/sample-building-detail.webp' },
    interior: { id:'photo-1600210492486-724fe5c67fb0', alt:'Thoughtfully designed contemporary interior with neutral furniture', position:'center 50%', src:'assets/sample-villas.webp' },
    campus: { id:'photo-1497366858526-0766cadbe8fa', alt:'Communal workplace and learning environment', position:'center 50%', src:'assets/sample-institutional.webp' }
  },
  heroSlides: [
    { image:'hero', eyebrow:'Constructing Tomorrow Landmarks.', title:'Building a Better Tomorrow', subtitle:'From visionary designs to world-class execution.', href:'/projects' },
    { image:'crane', eyebrow:'About CAD Construction', title:'Engineering Excellence. Building Trust.', subtitle:'Quality, innovation and integrity in every step.', href:'/about' },
    { image:'garden', eyebrow:'Design & Build', title:'Spaces shaped around the way we live.', subtitle:'Considered solutions from concept to completion.', href:'/services#design-build' },
    { image:'glass', eyebrow:'Our Services', title:'Ideas brought to life through collaboration.', subtitle:'Explore our construction and design capabilities.', href:'/services' }
  ],
  services: [
    { id:'design-build', name:'Design & Build', oneLine:'Integrated design and construction solutions.', description:'One coordinated approach, connecting early ideas, design decisions and on-site delivery.', icon:'cube', image:'garden', includes:['Early design coordination','Design development','Construction delivery','Handover support'] },
    { id:'general-construction', name:'General Construction', oneLine:'Quality construction with uncompromising standards.', description:'A practical delivery focus built around workmanship, planning and transparent communication.', icon:'hardhat', image:'crane', includes:['Construction planning','Trade coordination','Quality oversight','Site delivery'] },
    { id:'project-management', name:'Project Management', oneLine:'Expert management for successful delivery.', description:'Clear project controls to coordinate teams, manage decisions and keep delivery aligned with the brief.', icon:'clipboard', image:'glass', includes:['Scope and programme coordination','Budget visibility','Stakeholder reporting','Risk and quality coordination'] },
    { id:'architecture-urban-design', name:'Architecture & Urban Design', oneLine:'Timeless design for modern living.', description:'Design-led thinking that considers people, buildings and the places connecting them.', icon:'building', image:'museum', includes:['Concept architecture','Spatial planning','Context and urban analysis','Design coordination'] }
  ],
  projects: [
    {id:'courtyard-residences',name:'Courtyard Residences',location:'Islamabad, Pakistan',sector:'Residential',status:'Illustrative concept',image:'garden',gallery:[{image:'garden',tab:'Exterior',caption:'Illustrative residential exterior'},{image:'residence',tab:'Interior',caption:'Illustrative interior space'},{image:'crane',tab:'Site progress',caption:'Generic construction-site reference'}],serviceIds:['design-build','architecture-urban-design'],summary:'A landscape-connected residential concept with generous open spaces.',description:'An illustrative concept exploring calm residential spaces, planted courtyards and a balance between privacy and daylight. This project is a sample portfolio entry for reviewing the website layout, not a verified CAD Construction commission.'},
    {id:'central-exchange',name:'Central Exchange',location:'Lahore, Pakistan',sector:'Commercial',status:'Illustrative concept',image:'towers',gallery:[{image:'towers',tab:'Exterior',caption:'Commercial architecture reference'},{image:'glass',tab:'Interior',caption:'Illustrative workplace interior'},{image:'crane',tab:'Site progress',caption:'Generic construction-site image'}],serviceIds:['general-construction','project-management'],summary:'A contemporary commercial concept designed around light and connection.',description:'This sample concept pairs a clear street presence with flexible workspace and open public areas. Photography, name, location and scope are illustrative until the client provides a verified project record.'},
    {id:'learning-hub',name:'Civic Learning Hub',location:'Karachi, Pakistan',sector:'Institutional',status:'Illustrative concept',image:'library',gallery:[{image:'library',tab:'Interior',caption:'Learning environment reference'},{image:'museum',tab:'Exterior',caption:'Illustrative civic architecture'}],serviceIds:['architecture-urban-design','project-management'],summary:'A welcoming institutional concept for learning and community.',description:'An example institutional project entry describing adaptable teaching spaces and welcoming shared areas. It is not a claim about CAD Construction’s completed work.'},
    {id:'garden-villas',name:'Garden Villas',location:'Rawalpindi, Pakistan',sector:'Residential',status:'Illustrative concept',image:'residence',gallery:[{image:'residence',tab:'Interior',caption:'Contemporary residence reference'},{image:'garden',tab:'Exterior',caption:'Landscaped residential architecture'}],serviceIds:['design-build'],summary:'A family of residential spaces with a strong connection to nature.',description:'A sample residential concept showing how project narrative and imagery can be presented in the final portfolio.'},
    {id:'the-business-district',name:'The Business District',location:'Islamabad, Pakistan',sector:'Commercial',status:'Illustrative concept',image:'bridge',gallery:[{image:'bridge',tab:'Exterior',caption:'Commercial exterior reference'},{image:'office',tab:'Interior',caption:'Modern workspace reference'}],serviceIds:['general-construction','project-management'],summary:'An example workplace scheme with an adaptable architectural framework.',description:'This concept illustrates a commercial project page, including facts, gallery, scope tags and related projects.'},
    {id:'community-centre',name:'Community Centre',location:'Peshawar, Pakistan',sector:'Institutional',status:'Illustrative concept',image:'museum',gallery:[{image:'museum',tab:'Exterior',caption:'Institutional exterior reference'},{image:'library',tab:'Interior',caption:'Public interior reference'}],serviceIds:['architecture-urban-design'],summary:'A conceptual civic space for gathering, activity and shared learning.',description:'A sample institution-focused project to demonstrate portfolio categories without claiming a real commission.'},
    {id:'urban-homes',name:'Urban Homes',location:'Lahore, Pakistan',sector:'Residential',status:'Illustrative concept',image:'interior',gallery:[{image:'interior',tab:'Interior',caption:'Illustrative contemporary interior'},{image:'garden',tab:'Exterior',caption:'Residential garden reference'}],serviceIds:['design-build'],summary:'A residential concept centred on functional and welcoming everyday spaces.',description:'An illustrative example of how CAD may showcase finished residential work once verified images and facts are available.'},
    {id:'corporate-plaza',name:'Corporate Plaza',location:'Karachi, Pakistan',sector:'Commercial',status:'Illustrative concept',image:'plaza',gallery:[{image:'plaza',tab:'Exterior',caption:'Urban commercial architecture reference'},{image:'glass',tab:'Interior',caption:'Workplace architecture reference'}],serviceIds:['general-construction','project-management'],summary:'A flexible commercial development concept for an active city location.',description:'This portfolio entry is fictional and used only to demonstrate the expected grid, filters and detail template.'},
    {id:'education-campus',name:'Education Campus',location:'Islamabad, Pakistan',sector:'Institutional',status:'Illustrative concept',image:'campus',gallery:[{image:'campus',tab:'Interior',caption:'Learning environment reference'},{image:'towers',tab:'Exterior',caption:'Institutional built-form reference'}],serviceIds:['architecture-urban-design','project-management'],summary:'A people-focused education campus concept with connected shared spaces.',description:'An example project page illustrating the institutional sector and how services connect to the portfolio.'},
    {id:'the-retreat',name:'The Retreat',location:'Murree, Pakistan',sector:'Residential',status:'Illustrative concept',image:'greenery',gallery:[{image:'greenery',tab:'Exterior',caption:'Landscape reference'},{image:'garden',tab:'Interior',caption:'Residential architecture reference'}],serviceIds:['architecture-urban-design'],summary:'A landscape-led residential concept with a quiet architectural character.',description:'A purely conceptual portfolio entry, ready to be replaced when the client provides project data.'},
    {id:'metropolitan-offices',name:'Metropolitan Offices',location:'Lahore, Pakistan',sector:'Commercial',status:'Illustrative concept',image:'office',gallery:[{image:'office',tab:'Interior',caption:'Modern workspace concept'},{image:'towers',tab:'Exterior',caption:'High-rise architecture reference'}],serviceIds:['general-construction'],summary:'An illustrative commercial workplace built around collaboration.',description:'Example-only project entry for testing multi-page portfolio pagination.'},
    {id:'public-forum',name:'The Public Forum',location:'Karachi, Pakistan',sector:'Institutional',status:'Illustrative concept',image:'skyline',gallery:[{image:'skyline',tab:'Exterior',caption:'Civic architecture context'},{image:'library',tab:'Interior',caption:'Shared learning space reference'}],serviceIds:['project-management'],summary:'A conceptual gathering space for civic and educational programmes.',description:'A sample portfolio project. All project-specific facts and imagery require client verification before launch.'}
  ],
  careers: []
};
