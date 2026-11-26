using System.ComponentModel.DataAnnotations;
using System.Text.Json;
using CounterQuote.Api.Controllers;
using CounterQuote.Api.Data;
using CounterQuote.Api.Models;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;

namespace CounterQuote.Api.Tests;

public class JobsControllerTests : IDisposable
{
    private readonly SqliteConnection _connection = new("Data Source=:memory:");

    public JobsControllerTests()
    {
        _connection.Open();
        using AppDbContext db = CreateDb();
        db.Database.Migrate();
    }

    public void Dispose() => _connection.Dispose();

    private AppDbContext CreateDb() => new(new DbContextOptionsBuilder<AppDbContext>().UseSqlite(_connection).Options);

    [Fact]
    public async Task Created_job_can_be_read_back()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job { CustomerName = "Rivera", Material = "Quartz" });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        Assert.Equal("Rivera", job.CustomerName);
        Assert.Equal("Quartz", job.Material);
    }

    [Fact]
    public async Task Updating_a_job_saves_the_changes_and_keeps_its_created_date()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera", Material = "Quartz", CreatedDate = new DateTime(2026, 1, 2) });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        await new JobsController(db).Update(id, new Job { CustomerName = "Rivera", Material = "Marble" });

        using AppDbContext readDb = CreateDb();
        Job job = readDb.Jobs.Single();
        Assert.Equal("Marble", job.Material);
        Assert.Equal(new DateTime(2026, 1, 2), job.CreatedDate);
    }

    private static JsonElement Json(string json) => JsonSerializer.Deserialize<JsonElement>(json);

    [Fact]
    public async Task Drawing_is_saved_and_read_back()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job
            {
                CustomerName = "Rivera",
                Material = "quartz-2",
                Drawing = Json("""{ "version": 1, "pieces": [ { "id": "a", "legs": [ { "length": 96, "depth": 25.5 } ] } ] }"""),
            });

        using AppDbContext readDb = CreateDb();
        Job job = Assert.Single(await new JobsController(readDb).GetAll());
        JsonElement leg = job.Drawing!.Value.GetProperty("pieces")[0].GetProperty("legs")[0];
        Assert.Equal(96, leg.GetProperty("length").GetDouble());
        Assert.Equal(25.5, leg.GetProperty("depth").GetDouble());
    }

    [Fact]
    public async Task Updating_a_job_replaces_its_drawing()
    {
        int id;
        using (AppDbContext db = CreateDb())
        {
            db.Jobs.Add(new Job { CustomerName = "Rivera", Drawing = Json("""{ "pieces": [], "splashHeight": 4 }""") });
            db.SaveChanges();
            id = db.Jobs.Single().Id;
        }

        using (AppDbContext db = CreateDb())
            await new JobsController(db).Update(id, new Job { CustomerName = "Rivera", Drawing = Json("""{ "pieces": [], "splashHeight": 18 }""") });

        using AppDbContext readDb = CreateDb();
        Assert.Equal(18, readDb.Jobs.Single().Drawing!.Value.GetProperty("splashHeight").GetInt32());
    }

    [Fact]
    public async Task A_job_without_a_drawing_still_saves()
    {
        using (AppDbContext db = CreateDb())
            await new JobsController(db).Create(new Job { CustomerName = "Rivera" });

        using AppDbContext readDb = CreateDb();
        Assert.Null(readDb.Jobs.Single().Drawing);
    }

    [Fact]
    public async Task Deleting_a_job_removes_it()
    {
        using AppDbContext db = CreateDb();
        db.Jobs.Add(new Job { CustomerName = "Rivera" });
        db.SaveChanges();
        int id = db.Jobs.Single().Id;

        Assert.IsType<NoContentResult>(await new JobsController(db).Delete(id));
        Assert.IsType<NotFoundResult>(await new JobsController(db).Delete(id));
        Assert.Empty(CreateDb().Jobs);
    }

    [Fact]
    public void A_drawing_that_is_not_an_object_is_rejected()
    {
        var job = new Job { CustomerName = "Rivera", Drawing = Json("[1, 2]") };
        var results = new List<ValidationResult>();
        Assert.False(Validator.TryValidateObject(job, new ValidationContext(job), results, validateAllProperties: true));
        Assert.Contains(results, r => r.MemberNames.Contains(nameof(Job.Drawing)));
    }
}
