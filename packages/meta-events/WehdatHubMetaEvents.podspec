require "json"

package = JSON.parse(File.read(File.join(__dir__, "package.json")))

Pod::Spec.new do |s|
  s.name = "WehdatHubMetaEvents"
  s.version = package["version"]
  s.summary = package["description"]
  s.license = "UNLICENSED"
  s.homepage = "https://github.com/PPHelios/WehdatHub-App"
  s.authors = "WehdatHub"
  s.source = { :git => "https://github.com/PPHelios/WehdatHub-App.git" }
  s.platforms = { :ios => "15.5" }
  s.source_files = "ios/**/*.{h,m}"
  s.dependency "FBSDKCoreKit", "~> 18.0"

  install_modules_dependencies(s)
end
