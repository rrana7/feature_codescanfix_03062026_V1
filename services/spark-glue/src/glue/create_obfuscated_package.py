import sys
import os
import zipfile
import subprocess
import shutil

def create_obfuscated_package():
    # Set pyarmor configuration
    subprocess.run(['pyarmor', 'cfg', 'restrict_module=0'])
    
    # Run pyarmor command
    subprocess.run(['pyarmor', 'gen', '--platform', 'linux.x86_64', 'spark_sql_job.py'])
    
    # Create zip file of runtime
    runtime_path = 'dist/pyarmor_runtime_000000'
    zip_path = 'spark.zip'
    
    with zipfile.ZipFile(zip_path, 'w', zipfile.ZIP_DEFLATED) as zipf:
        # Zip all files in pyarmor_runtime_000000
        for root, dirs, files in os.walk(runtime_path):
            for file in files:
                file_path = os.path.join(root, file)
                # Keep the pyarmor_runtime_000000 folder in the path
                arcname = os.path.join('pyarmor_runtime_000000', file)
                zipf.write(file_path, arcname)
    
    print(f"Created {zip_path}")
    
    # Read the obfuscated code from dist/spark_sql_job.py
    with open('dist/spark_sql_job.py', 'r') as f:
        obfuscated_code = f.read()
    
    # Add proper indentation to the obfuscated code
    indented_code = '\n'.join('    ' + line for line in obfuscated_code.splitlines())
    
    # Create the loader script with the obfuscated code
    loader_script = f'''import sys
import os
import zipfile

# First, let's see what's inside the zip file
with zipfile.ZipFile('/tmp/spark.zip', 'r') as zip_ref:
    print("Contents of spark.zip:")
    for file in zip_ref.namelist():
        print(f" - {{file}}")

    # Extract the contents
    zip_ref.extractall('/tmp')

# Add the extracted directory to Python path
sys.path.insert(0, '/tmp')

# Now try to import pyarmor and run the obfuscated code
try:
{indented_code}
except Exception as e:
    print(f"Error importing pyarmor: {{e}}")
'''

    # Write the loader script
    with open('loader.py', 'w') as f:
        f.write(loader_script)
    
    print("Created loader.py")
    
    # Clean up dist directory
    if os.path.exists('dist'):
        shutil.rmtree('dist')

if __name__ == "__main__":
    create_obfuscated_package()
