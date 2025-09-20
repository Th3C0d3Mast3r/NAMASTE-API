# NAMASTE-API
This is for the SIH we doing

So, currently, I have the code ready.
Just add a `.env` where you add `WHO_CLIENT_SECRET` and `WHO_CLIENT_ID` (ofc, this access will be given by @Th3C0d3Mast3r)

Once this is done, do the basic things of `npm i` in the backend folder. Then, just run the `node server.js`.
Once this is done, you head to the `mappings/` route where you have to first add the `.xlsx` formatted Ayurveda or Siddha Code from the website-
https://namaste.ayush.gov.in/ayurveda

**NOTE:** The file that you will download will be a `.xls` type, and it will require a manual typecasting (aka, save as) in the excel, to `.xlsx`. Once this file conversion is done, only then upload and refresh the Database!

This, when run properly, will be added to your Database as well, which will be created in the local mongo
And then, you can build up on it [EDIT- I have made the things proper now-so, just hard-test it, and INJOY!]