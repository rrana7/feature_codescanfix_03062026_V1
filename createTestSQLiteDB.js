const knex = require('knex');

// Establish the SQLite database connection
const db = knex({
    client: 'sqlite3',
    connection: {
        filename: './server/databases/employee.db'
    },
    useNullAsDefault: true // SQLite needs this setting
});

// Define the seed data
const employees = [
    { name: 'John Doe', location: 'New York', position: 'Software Engineer', email: 'john.doe@example.com' },
    { name: 'Jane Smith', location: 'San Francisco', position: 'Product Manager', email: 'jane.smith@example.com' },
    { name: 'Alice Johnson', location: 'Los Angeles', position: 'Designer', email: 'alice.johnson@example.com' },
    { name: 'Bob Brown', location: 'Chicago', position: 'DevOps Engineer', email: 'bob.brown@example.com' },
    { name: 'Charlie Davis', location: 'Seattle', position: 'Data Scientist', email: 'charlie.davis@example.com' },
    { name: 'Danielle White', location: 'Austin', position: 'Marketing Specialist', email: 'danielle.white@example.com' },
    { name: 'Ethan Harris', location: 'Denver', position: 'Sales Manager', email: 'ethan.harris@example.com' },
    { name: 'Fiona Adams', location: 'Boston', position: 'Content Writer', email: 'fiona.adams@example.com' },
    { name: 'George Clark', location: 'Miami', position: 'UX Researcher', email: 'george.clark@example.com' },
    { name: 'Hannah Walker', location: 'Philadelphia', position: 'HR Specialist', email: 'hannah.walker@example.com' }
];

// Function to initialize the database and seed with data
async function initDatabase() {
    try {
        // Drop the table if it exists
        await db.schema.dropTableIfExists('employees');

        // Create the table
        await db.schema.createTable('employees', table => {
            table.increments('id').primary(); // Primary key
            table.string('name').notNullable();
            table.string('location').notNullable();
            table.string('position').notNullable();
            table.string('email').notNullable();
        });

        // Insert seed data
        await db('employees').insert(employees);

        console.log('Database has been initialized and seeded.');
    } catch (error) {
        console.error('Error initializing database:', error);
    } finally {
        // Close the database connection
        await db.destroy();
    }
}

// Run the function to initialize and seed the database
initDatabase();