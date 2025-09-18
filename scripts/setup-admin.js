import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY; // This should be your service role key, not anon key

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing required environment variables:');
  console.error('- VITE_SUPABASE_URL');
  console.error('- SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

// Create Supabase client with service role key for admin operations
const supabase = createClient(supabaseUrl, supabaseServiceKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false
  }
});

async function setupAdmin() {
  const adminEmail = 'szaid@gmail.com';
  const adminPassword = 'NL6UtpvorDzX8RLETiaC';
  const adminName = 'Szaid';

  try {
    console.log('🚀 Setting up admin user...');

    // Step 1: Create the user account
    console.log('📝 Creating user account...');
    const { data: authData, error: authError } = await supabase.auth.admin.createUser({
      email: adminEmail,
      password: adminPassword,
      email_confirm: true // Auto-confirm the email
    });

    if (authError) {
      if (authError.message.includes('already registered')) {
        console.log('ℹ️  User already exists, fetching user data...');
        
        // Get existing user
        const { data: users, error: getUserError } = await supabase.auth.admin.listUsers();
        if (getUserError) throw getUserError;
        
        const existingUser = users.users.find(user => user.email === adminEmail);
        if (!existingUser) {
          throw new Error('User exists but could not be found');
        }
        
        authData.user = existingUser;
      } else {
        throw authError;
      }
    }

    const userId = authData.user.id;
    console.log(`✅ User account ready with ID: ${userId}`);

    // Step 2: Check if admin record already exists
    console.log('🔍 Checking existing admin records...');
    const { data: existingAdmin, error: checkError } = await supabase
      .from('admins')
      .select('*')
      .eq('user_id', userId)
      .single();

    if (checkError && checkError.code !== 'PGRST116') {
      throw checkError;
    }

    if (existingAdmin) {
      console.log('ℹ️  Admin record already exists');
      console.log(`✅ Admin setup complete for ${adminEmail}`);
      return;
    }

    // Step 3: Add user to admins table
    console.log('👑 Adding user to admins table...');
    const { data: adminData, error: adminError } = await supabase
      .from('admins')
      .insert([
        {
          user_id: userId,
          name: adminName,
          email: adminEmail
        }
      ])
      .select()
      .single();

    if (adminError) {
      throw adminError;
    }

    console.log('✅ Admin record created successfully');
    console.log('\n🎉 Admin setup complete!');
    console.log(`📧 Email: ${adminEmail}`);
    console.log(`🔑 Password: ${adminPassword}`);
    console.log(`👤 Name: ${adminName}`);
    console.log(`🆔 User ID: ${userId}`);
    console.log(`🏷️  Admin ID: ${adminData.id}`);

  } catch (error) {
    console.error('❌ Error setting up admin:', error.message);
    process.exit(1);
  }
}

// Run the setup
setupAdmin();