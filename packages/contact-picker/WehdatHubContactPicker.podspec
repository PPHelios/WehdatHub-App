require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name = "WehdatHubContactPicker"
  s.version = package["version"]
  s.summary = package["description"]
  s.license = "UNLICENSED"
  s.authors = "WehdatHub"
  s.source = { :path => "." }
  s.platforms = { :ios => "15.5" }
  s.source_files = "ios/**/*.{h,m}"
  s.frameworks = "ContactsUI", "Contacts"

  install_modules_dependencies(s)
end
